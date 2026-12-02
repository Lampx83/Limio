import type { Job } from "bullmq";
import { prisma } from "@feedbackme/db";
import {
  essayAnswerText,
  finishExamAiGradeBatch,
  IntegrationError,
  loadExamAiGradeBatchForRunner,
  recordExamAiGradeBatchProgress,
} from "@feedbackme/core-lms";
import { AiTutorError } from "@feedbackme/core-feedback";
import { suggestForExamAnswer, type ExamEssaySuggestResult } from "../examEssayAiSuggest";
import { getExamAiGradeBatchQueue, QUEUE_NAMES } from "./index";

/**
 * Chấm câu tự luận trong đề thi bằng AI hàng loạt (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md, AC3/AC7).
 *
 * Chạy TUẦN TỰ từng bài trong hàng đợi của lô, mỗi bài qua đúng `suggestForExamAnswer` (cùng đường với nút "Gợi ý
 * chấm" từng bài). Chỉ lưu đề xuất; không bao giờ ghi điểm chốt. Tiến độ nằm trong DB nên job chạy tiếp được sau retry
 * (cursor = số bài đã xử lý) và giao diện đọc được dù đóng trang.
 */
export type ExamAiGradeBatchJobData = { batchId: string };
export type ExamAiGradeBatchJobResult = { batchId: string; status: string };

/** Hết ví hoặc chạm trần: dừng sạch cả lô, giữ đề xuất đã có, để giảng viên chạy tiếp sau khi nạp. */
const HALT_CODES = new Set(["no_token_budget", "global_token_cap", "daily_token_cap", "rate_limited"]);

type SuggestFn = (userId: string, answerId: string, opts: { batchId: string }) => Promise<ExamEssaySuggestResult>;

export async function runExamAiGradeBatch(
  batchId: string,
  // Tiêm được để test không cần khoá AI thật.
  suggest: SuggestFn = suggestForExamAnswer,
): Promise<ExamAiGradeBatchJobResult> {
  const first = await loadExamAiGradeBatchForRunner(batchId);
  if (!first || first.status !== "running") return { batchId, status: first?.status ?? "missing" };

  for (let i = first.cursor; i < first.queue.length; i++) {
    const cur = await loadExamAiGradeBatchForRunner(batchId);
    if (!cur || cur.status !== "running") return { batchId, status: cur?.status ?? "missing" };
    if (cur.stopRequested) {
      await finishExamAiGradeBatch(batchId, { status: "stopped" });
      return { batchId, status: "stopped" };
    }

    const answerId = first.queue[i]!;
    // Giảng viên có thể đã chốt tay bài này trong lúc lô chạy — đừng tốn token.
    const row = await prisma.examAnswer.findUnique({
      where: { id: answerId },
      select: { needsGrading: true, manualScore: true, answerJson: true },
    });
    if (!row || !row.needsGrading || row.manualScore !== null) {
      await recordExamAiGradeBatchProgress(batchId, { kind: "skipped", answerId, code: "already_graded" });
      continue;
    }
    if (!essayAnswerText(row.answerJson).trim()) {
      await recordExamAiGradeBatchProgress(batchId, { kind: "skipped", answerId, code: "empty_answer" });
      continue;
    }

    try {
      const r = await suggest(first.startedById, answerId, { batchId });
      if (r.kind === "ok") {
        await recordExamAiGradeBatchProgress(batchId, { kind: "done", answerId, tokens: r.tokens });
      } else if (r.kind === "empty") {
        await recordExamAiGradeBatchProgress(batchId, { kind: "skipped", answerId, code: "empty_answer" });
      } else {
        // AI trả sai khuôn nên không có điểm đọc được: không phải đề xuất — để giảng viên chạy lại. Token vẫn tính.
        await recordExamAiGradeBatchProgress(batchId, {
          kind: "failed",
          answerId,
          code: "score_unreadable",
          tokens: r.tokens,
        });
      }
    } catch (e) {
      const c = classify(e);
      if (c.halt) {
        await finishExamAiGradeBatch(batchId, { status: "halted", haltReason: c.code });
        return { batchId, status: "halted" };
      }
      await recordExamAiGradeBatchProgress(batchId, { kind: c.skip ? "skipped" : "failed", answerId, code: c.code });
    }
  }

  await finishExamAiGradeBatch(batchId, { status: "completed" });
  return { batchId, status: "completed" };
}

function isKeyMissing(e: unknown): boolean {
  return (e instanceof IntegrationError && e.code === "key_not_found") || (e as Error)?.message === "openai_not_configured";
}

export function classify(e: unknown): { code: string; halt: boolean; skip: boolean } {
  if (e instanceof AiTutorError) return { code: e.code, halt: HALT_CODES.has(e.code), skip: false };
  if (isKeyMissing(e)) return { code: "openai_not_configured", halt: true, skip: false };
  const code = (e as { code?: string })?.code;
  // Mất quyền sửa đề giữa chừng: dừng cả lô, đừng chấm tiếp thay người không còn quyền.
  if (code === "forbidden") return { code: "forbidden", halt: true, skip: false };
  // Bài bị xoá / không còn là câu chấm tay: không phải lỗi của AI.
  if (code === "answer_not_found" || code === "not_manual_gradable") return { code, halt: false, skip: true };
  return { code: "ai_error", halt: false, skip: false };
}

export async function processExamAiGradeBatchJob(
  job: Job<ExamAiGradeBatchJobData, ExamAiGradeBatchJobResult>,
): Promise<ExamAiGradeBatchJobResult> {
  try {
    return await runExamAiGradeBatch(job.data.batchId);
  } catch (err) {
    // Lỗi ngoài dự kiến (DB chập chờn…): để BullMQ retry, chạy tiếp từ cursor. Hết lượt thì đóng lô, nếu không nó
    // ở `running` mãi và chặn việc chạy lô mới.
    if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
      await finishExamAiGradeBatch(job.data.batchId, { status: "halted", haltReason: "internal_error" }).catch(() => {});
    }
    throw err;
  }
}

/**
 * Xếp hàng chạy. Máy dev thường có Redis nhưng không chạy worker, nên ngoài production chạy thẳng trong tiến trình
 * (nền); đặt AI_GRADE_BATCH_MODE=queue để thử hàng đợi thật, =inline để ép chạy trực tiếp (cùng biến với các lô khác).
 */
export async function dispatchExamAiGradeBatch(data: ExamAiGradeBatchJobData): Promise<"queued" | "inline"> {
  const mode = process.env.AI_GRADE_BATCH_MODE;
  const runInline = () => {
    void runExamAiGradeBatch(data.batchId).catch(async (e) => {
      console.error(`[exam-ai-grade-batch] inline failed (${data.batchId}):`, e);
      await finishExamAiGradeBatch(data.batchId, { status: "halted", haltReason: "internal_error" }).catch(() => {});
    });
    return "inline" as const;
  };
  if (mode === "inline" || (mode !== "queue" && process.env.NODE_ENV !== "production")) return runInline();
  try {
    await getExamAiGradeBatchQueue().add("run", data, { jobId: `exam-ai-grade-${data.batchId}` });
    return "queued";
  } catch (err) {
    console.error(`[exam-ai-grade-batch] enqueue failed (${data.batchId}), chạy trực tiếp:`, (err as Error).message);
    return runInline();
  }
}

export const EXAM_AI_GRADE_BATCH_QUEUE = QUEUE_NAMES.examAiGradeBatch;
