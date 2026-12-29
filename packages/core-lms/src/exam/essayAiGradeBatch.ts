import { createHash } from "node:crypto";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, confirmQuotedInstruction, findGradingInstruction } from "@feedbackme/shared-types";
import { assertCanEditExam, CourseAuthzError } from "../courses/authz";
import { emitEvent } from "../learning/events";
import { gradeManualExamAnswer } from "./manual-grading";
import { ExamError } from "./types";

/**
 * Chấm câu tự luận trong đề thi bằng AI hàng loạt + nhập rubric ở trang chấm
 * (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md).
 *
 * File này chỉ giữ phần KHÔNG gọi AI: lưu rubric, chọn bài, vòng đời của một "lô", lưu đề xuất, chốt theo đề xuất.
 * Lời gọi AI nằm ở apps/web (core-lms không import core-feedback — CLAUDE.md §4.3).
 *
 * Đề xuất nằm ở `ExamAnswerAiSuggestion`, tách khỏi điểm chốt. `ExamAnswer.manualScore` chỉ đổi qua
 * `gradeManualExamAnswer` — kể cả "Chốt theo đề xuất AI" ở đây.
 */

export class ExamAiGradeBatchError extends Error {
  constructor(
    public readonly code:
      | "forbidden"
      | "exam_not_found"
      | "exam_oral"
      | "batch_running"
      | "nothing_to_grade"
      | "question_not_essay",
    public readonly details?: unknown,
  ) {
    super(code);
  }
}

// ─── Rubric ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Cùng trần với `EssayConfig.rubric` (trình soạn câu hỏi). */
export const ESSAY_RUBRIC_MAX_CHARS = 5_000;

/** Băm rubric đã chuẩn hoá khoảng trắng; đổi rubric ⇒ đổi băm ⇒ đề xuất cũ bị đánh dấu "chấm theo rubric cũ". */
export function hashRubric(rubric: string | null | undefined): string {
  const norm = (rubric ?? "").replace(/\s+/g, " ").trim();
  return createHash("sha256").update(norm).digest("hex").slice(0, 16);
}

export function rubricOfConfig(config: unknown): string {
  const r = (config as { rubric?: unknown } | null)?.rubric;
  return typeof r === "string" ? r : "";
}

/**
 * Lưu rubric của MỘT câu tự luận ngay ở trang chấm. Chỉ đổi `config.rubric`, giữ nguyên phần còn lại của `config`
 * (số từ tối thiểu…). Đề đã có bài nộp hay đã đóng vẫn sửa được (rubric không đổi điểm đã chấm); đề lưu trữ thì không.
 */
export async function setEssayRubric(
  actorUserId: string,
  questionId: string,
  rubric: string,
  db: PrismaClient = prisma,
): Promise<{ rubric: string; rubricHash: string }> {
  const q = await db.examQuestion.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      type: true,
      config: true,
      exam: { select: { id: true, kind: true, status: true, courseId: true, createdById: true, ownerContentItemId: true } },
    },
  });
  if (!q) throw new ExamError("validation_failed", "question_not_found");
  try {
    await assertCanEditExam(actorUserId, q.exam, db);
  } catch (e) {
    if (e instanceof CourseAuthzError) throw new ExamAiGradeBatchError("forbidden");
    throw e;
  }
  if (q.exam.status === "archived") throw new ExamError("exam_not_draft");
  if (q.type !== "essay") throw new ExamAiGradeBatchError("question_not_essay");
  if (rubric.length > ESSAY_RUBRIC_MAX_CHARS) {
    throw new ExamError("validation_failed", { rubric: `max_${ESSAY_RUBRIC_MAX_CHARS}` });
  }
  const trimmed = rubric.trim();
  const config = { ...((q.config as Record<string, unknown> | null) ?? {}) };
  if (trimmed) config.rubric = trimmed;
  else delete config.rubric;
  await db.examQuestion.update({ where: { id: questionId }, data: { config: config as Prisma.InputJsonValue } });
  return { rubric: trimmed, rubricHash: hashRubric(trimmed) };
}

// ─── Đọc phản hồi của AI (hàm thuần) ────────────────────────────────────────────────────────────────────────

/** Làm tròn một chữ số thập phân, kẹp 0..maxPoints. */
export function clampEssayScore(score: number, maxPoints: number): number {
  const v = Math.max(0, Math.min(maxPoints, score));
  return Math.round(v * 10) / 10;
}

function readLooseString(raw: string, key: string): string | null {
  const m = new RegExp(`"${key}"\\s*:\\s*"`).exec(raw);
  if (!m) return null;
  let out = "";
  for (let i = m.index + m[0].length; i < raw.length; i++) {
    const c = raw[i]!;
    if (c === "\\") {
      const n = raw[i + 1];
      if (n === undefined) break;
      if (n === "n") out += "\n";
      else if (n === "t") out += "\t";
      else if (n === "u" && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
        out += String.fromCharCode(parseInt(raw.slice(i + 2, i + 6), 16));
        i += 4;
      } else out += n;
      i++;
      continue;
    }
    if (c === '"') return out; // chuỗi đóng đủ
    out += c;
  }
  return out; // chuỗi bị cắt giữa chừng: lấy phần đọc được
}

/**
 * Đọc câu trả lời JSON của AI: `{"suggestedScore": n, "reasoning": "..."}`. Chịu được JSON bị cắt giữa chừng (lấy
 * điểm và phần lý do đọc được) vì từng có sự cố trần đầu ra quá thấp. Không có điểm đọc được ⇒ `score = null` và
 * KHÔNG trả lại văn bản thô làm lý do (lý do có thể được điền sẵn vào nhận xét sinh viên thấy).
 */
export function parseEssayGradeResponse(raw: string, maxPoints: number): { score: number | null; reasoning: string } {
  const text = (raw ?? "").trim();
  let score: number | null = null;
  let reasoning = "";
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const s = j.suggestedScore ?? j.score;
    const n = typeof s === "number" ? s : typeof s === "string" ? Number(s) : NaN;
    if (Number.isFinite(n)) score = n;
    const r = j.reasoning ?? j.summary ?? j.feedback;
    if (typeof r === "string") reasoning = r;
  } catch {
    const m = /"(?:suggestedScore|score)"\s*:\s*"?(-?\d+(?:[.,]\d+)?)/.exec(text);
    if (m) {
      const n = Number(m[1]!.replace(",", "."));
      if (Number.isFinite(n)) score = n;
    }
    reasoning = readLooseString(text, "reasoning") ?? readLooseString(text, "summary") ?? "";
  }
  return { score: score === null ? null : clampEssayScore(score, maxPoints), reasoning: reasoning.trim() };
}

/** Câu mô hình chỉ ra là lời nhắn cho người chấm; chỉ nhận khi câu đó có thật trong phần bài đã gửi. */
export function readQuotedInstruction(sentText: string, rawResponse: string): string | null {
  try {
    return confirmQuotedInstruction(sentText, (JSON.parse(rawResponse) as { instructionToGrader?: unknown }).instructionToGrader);
  } catch {
    return null;
  }
}

// ─── Chọn bài (hàm thuần) ───────────────────────────────────────────────────────────────────────────────────

/** `new` = chưa có đề xuất; `stale` = chỉ đề xuất chấm theo rubric cũ; `all` = mọi bài chưa chốt có chữ. */
export type EssayAiGradeMode = "new" | "stale" | "all";

export type EssayAiGradeExcludeReason = "already_graded" | "empty_answer" | "has_suggestion" | "fresh_suggestion" | "no_suggestion";

export interface EssayAiGradeCandidate {
  answerId: string;
  questionId: string;
  submittedAt: Date | null;
  /** Còn chờ chấm (chưa chốt). */
  needsGrading: boolean;
  manualScore: number | null;
  /** Số ký tự của bài làm (đã bỏ khoảng trắng đầu cuối). */
  answerChars: number;
  promptChars: number;
  rubricChars: number;
  /** Băm rubric của đề xuất đã có (null = chưa có đề xuất). */
  suggestionRubricHash: string | null;
  /** Băm rubric hiện tại của câu. */
  currentRubricHash: string;
}

export interface EssayAiGradeTarget {
  answerId: string;
  questionId: string;
  estimatedTokens: number;
}

// Ước lượng, không phải số đo. Tiếng Việt ~3 ký tự/token; cộng phần AI viết ra (JSON điểm + lý do) và khung prompt.
const CHARS_PER_TOKEN = 3;
const FIXED_OVERHEAD_TOKENS = 600;
const OUTPUT_TOKENS = 400;
const MAX_ESTIMATE_TOKENS = 20_000;

export function estimateEssayAiGradeTokens(c: Pick<EssayAiGradeCandidate, "answerChars" | "promptChars" | "rubricChars">): number {
  const chars = Math.max(0, c.answerChars) + Math.max(0, c.promptChars) + Math.max(0, c.rubricChars);
  return Math.min(FIXED_OVERHEAD_TOKENS + OUTPUT_TOKENS + Math.ceil(chars / CHARS_PER_TOKEN), MAX_ESTIMATE_TOKENS);
}

export function isEssaySuggestionStale(c: Pick<EssayAiGradeCandidate, "suggestionRubricHash" | "currentRubricHash">): boolean {
  return c.suggestionRubricHash !== null && c.suggestionRubricHash !== c.currentRubricHash;
}

export function selectEssayAiGradeTargets(
  rows: EssayAiGradeCandidate[],
  opts: { mode: EssayAiGradeMode; questionId?: string | null },
): { targets: EssayAiGradeTarget[]; excluded: { answerId: string; reason: EssayAiGradeExcludeReason }[] } {
  const excluded: { answerId: string; reason: EssayAiGradeExcludeReason }[] = [];
  const targets: EssayAiGradeTarget[] = [];
  const sorted = [...rows]
    .filter((r) => !opts.questionId || r.questionId === opts.questionId)
    .sort(
      (a, b) =>
        (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0) || a.answerId.localeCompare(b.answerId),
    );
  for (const r of sorted) {
    if (!r.needsGrading || r.manualScore !== null) {
      excluded.push({ answerId: r.answerId, reason: "already_graded" });
      continue;
    }
    if (r.answerChars === 0) {
      excluded.push({ answerId: r.answerId, reason: "empty_answer" });
      continue;
    }
    const has = r.suggestionRubricHash !== null;
    const stale = isEssaySuggestionStale(r);
    if (opts.mode === "new" && has) {
      excluded.push({ answerId: r.answerId, reason: "has_suggestion" });
      continue;
    }
    if (opts.mode === "stale" && !stale) {
      excluded.push({ answerId: r.answerId, reason: has ? "fresh_suggestion" : "no_suggestion" });
      continue;
    }
    targets.push({ answerId: r.answerId, questionId: r.questionId, estimatedTokens: estimateEssayAiGradeTokens(r) });
  }
  return { targets, excluded };
}

export interface EssayAiGradeSummary {
  /** Bài tự luận chờ chấm có chữ (đối tượng của lô). */
  gradable: number;
  /** Chưa có đề xuất. */
  withoutSuggestion: number;
  /** Có đề xuất, chấm theo rubric hiện tại. */
  fresh: number;
  /** Có đề xuất nhưng rubric đã đổi sau đó. */
  stale: number;
  /** Bài bỏ trống chờ chấm. */
  empty: number;
  /** Bài đã chốt (không chạy). */
  graded: number;
}

export function summarizeEssayAiGrade(rows: EssayAiGradeCandidate[]): EssayAiGradeSummary {
  const s: EssayAiGradeSummary = { gradable: 0, withoutSuggestion: 0, fresh: 0, stale: 0, empty: 0, graded: 0 };
  for (const r of rows) {
    if (!r.needsGrading || r.manualScore !== null) s.graded++;
    else if (r.answerChars === 0) s.empty++;
    else {
      s.gradable++;
      if (r.suggestionRubricHash === null) s.withoutSuggestion++;
      else if (isEssaySuggestionStale(r)) s.stale++;
      else s.fresh++;
    }
  }
  return s;
}

/** Chữ của bài làm tự luận (`answerJson.text`). */
export function essayAnswerText(answerJson: unknown): string {
  const t = (answerJson as { text?: unknown } | null)?.text;
  return typeof t === "string" ? t : "";
}

// ─── Nạp dữ liệu + kế hoạch ─────────────────────────────────────────────────────────────────────────────────

async function authorize(userId: string, examId: string, db: PrismaClient) {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: { id: true, kind: true, courseId: true, createdById: true, ownerContentItemId: true },
  });
  if (!exam) throw new ExamAiGradeBatchError("exam_not_found");
  if (exam.kind === "oral") throw new ExamAiGradeBatchError("exam_oral");
  try {
    await assertCanEditExam(userId, exam, db);
  } catch (e) {
    if (e instanceof CourseAuthzError) throw new ExamAiGradeBatchError("forbidden");
    throw e;
  }
  return exam;
}

/** Mọi bài tự luận của lượt đã nộp: cả chờ chấm lẫn đã chốt (để đếm), không giới hạn số lượng. */
async function loadCandidates(examId: string, db: PrismaClient): Promise<EssayAiGradeCandidate[]> {
  const rows = await db.examAnswer.findMany({
    where: {
      attempt: { examId, status: { in: ["submitted", "auto_submitted", "graded"] } },
      question: { type: "essay" },
    },
    select: {
      id: true,
      questionId: true,
      answerJson: true,
      needsGrading: true,
      manualScore: true,
      attempt: { select: { submittedAt: true } },
      question: { select: { prompt: true, config: true } },
      aiSuggestion: { select: { rubricHash: true } },
    },
  });
  return rows.map((r) => {
    const rubric = rubricOfConfig(r.question.config);
    return {
      answerId: r.id,
      questionId: r.questionId,
      submittedAt: r.attempt.submittedAt,
      needsGrading: r.needsGrading,
      manualScore: r.manualScore,
      answerChars: essayAnswerText(r.answerJson).trim().length,
      promptChars: r.question.prompt.length,
      rubricChars: rubric.length,
      suggestionRubricHash: r.aiSuggestion?.rubricHash ?? null,
      currentRubricHash: hashRubric(rubric),
    };
  });
}

/** Chỉ đọc: những bài sẽ chạy, ước lượng token và số đếm theo trạng thái — cho hộp xác nhận. */
export async function planExamAiGradeBatch(
  userId: string,
  examId: string,
  opts: { mode?: EssayAiGradeMode; questionId?: string | null },
  db: PrismaClient = prisma,
) {
  await authorize(userId, examId, db);
  const all = await loadCandidates(examId, db);
  const scoped = opts.questionId ? all.filter((r) => r.questionId === opts.questionId) : all;
  const { targets, excluded } = selectEssayAiGradeTargets(scoped, { mode: opts.mode ?? "new", questionId: opts.questionId });
  return {
    targets,
    excluded,
    summary: summarizeEssayAiGrade(scoped),
    estimatedTokens: targets.reduce((n, t) => n + t.estimatedTokens, 0),
    missingRubricQuestions: await countEssayQuestionsWithoutRubric(examId, opts.questionId ?? null, db),
  };
}

async function countEssayQuestionsWithoutRubric(examId: string, questionId: string | null, db: PrismaClient): Promise<number> {
  const qs = await db.examQuestion.findMany({
    where: { examId, type: "essay", ...(questionId ? { id: questionId } : {}) },
    select: { config: true },
  });
  return qs.filter((q) => !rubricOfConfig(q.config).trim()).length;
}

// ─── Vòng đời của lô ────────────────────────────────────────────────────────────────────────────────────────

/** Quá mốc này mà lô vẫn `running` thì coi như mất người chạy (worker chết, Redis bị xoá). */
export const EXAM_STALE_BATCH_MS = 2 * 60 * 60 * 1000;

function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: string }).code === "P2002";
}

export async function startExamAiGradeBatch(
  userId: string,
  examId: string,
  opts: { mode?: EssayAiGradeMode; questionId?: string | null; limit?: number },
  db: PrismaClient = prisma,
): Promise<{ batchId: string; total: number }> {
  const plan = await planExamAiGradeBatch(userId, examId, opts, db);
  const dead = await db.examAiGradeBatch.findMany({
    where: { examId, status: "running", startedAt: { lt: new Date(Date.now() - EXAM_STALE_BATCH_MS) } },
    select: { id: true },
  });
  for (const d of dead) await finishExamAiGradeBatch(d.id, { status: "halted", haltReason: "timeout" }, db);
  let ids = plan.targets.map((t) => t.answerId);
  if (opts.limit != null) ids = ids.slice(0, Math.max(0, opts.limit));
  if (ids.length === 0) throw new ExamAiGradeBatchError("nothing_to_grade");

  const exam = await db.exam.findUniqueOrThrow({ where: { id: examId }, select: { courseId: true } });
  try {
    return await db.$transaction(async (tx) => {
      const batch = await tx.examAiGradeBatch.create({
        data: { examId, questionId: opts.questionId ?? null, startedById: userId, queue: ids, total: ids.length },
        select: { id: true },
      });
      await emitEvent(
        userId,
        LearningEventType.GradingExamBatchStarted,
        { examId, batchId: batch.id, total: ids.length },
        { courseId: exam.courseId },
        tx,
      );
      return { batchId: batch.id, total: ids.length };
    });
  } catch (e) {
    // Chỉ mục duy nhất từng phần: mỗi đề tối đa một lô đang chạy.
    if (isUniqueViolation(e)) throw new ExamAiGradeBatchError("batch_running");
    throw e;
  }
}

export interface ExamAiGradeBatchView {
  id: string;
  status: "running" | "completed" | "stopped" | "halted";
  questionId: string | null;
  total: number;
  done: number;
  failed: number;
  skipped: number;
  tokensUsed: number;
  stopRequested: boolean;
  haltReason: string | null;
  problems: { answerId: string; code: string }[];
  startedAt: Date;
  finishedAt: Date | null;
}

/** Lô đang chạy, nếu không có thì lô gần nhất. */
export async function getExamAiGradeBatch(
  userId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<ExamAiGradeBatchView | null> {
  await authorize(userId, examId, db);
  const b =
    (await db.examAiGradeBatch.findFirst({ where: { examId, status: "running" } })) ??
    (await db.examAiGradeBatch.findFirst({ where: { examId }, orderBy: { startedAt: "desc" } }));
  if (!b) return null;
  return {
    id: b.id,
    status: b.status,
    questionId: b.questionId,
    total: b.total,
    done: b.done,
    failed: b.failed,
    skipped: b.skipped,
    tokensUsed: b.tokensUsed,
    stopRequested: b.stopRequested,
    haltReason: b.haltReason,
    problems: (b.problems as { answerId: string; code: string }[] | null) ?? [],
    startedAt: b.startedAt,
    finishedAt: b.finishedAt,
  };
}

export async function requestStopExamAiGradeBatch(
  userId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<{ stopped: boolean }> {
  await authorize(userId, examId, db);
  const r = await db.examAiGradeBatch.updateMany({ where: { examId, status: "running" }, data: { stopRequested: true } });
  return { stopped: r.count > 0 };
}

/** Cho người chạy lô (worker/inline) — không kiểm quyền, đã kiểm lúc tạo lô. `cursor` = số bài đã xử lý. */
export async function loadExamAiGradeBatchForRunner(batchId: string, db: PrismaClient = prisma) {
  const b = await db.examAiGradeBatch.findUnique({ where: { id: batchId } });
  if (!b) return null;
  return {
    id: b.id,
    examId: b.examId,
    startedById: b.startedById,
    status: b.status,
    stopRequested: b.stopRequested,
    queue: b.queue as string[],
    cursor: b.done + b.failed + b.skipped,
  };
}

export type ExamAiGradeBatchOutcome =
  | { kind: "done"; answerId: string; tokens: number }
  | { kind: "failed" | "skipped"; answerId: string; code: string; tokens?: number };

/** Mỗi bài trong hàng đợi tăng đúng một bộ đếm, nên cursor = done + failed + skipped và chạy tiếp được sau retry. */
export async function recordExamAiGradeBatchProgress(
  batchId: string,
  o: ExamAiGradeBatchOutcome,
  db: PrismaClient = prisma,
) {
  if (o.kind === "done") {
    await db.examAiGradeBatch.update({
      where: { id: batchId },
      data: { done: { increment: 1 }, tokensUsed: { increment: Math.max(0, o.tokens) } },
    });
    return;
  }
  // Một người chạy tuần tự mỗi lô nên đọc-rồi-ghi danh sách vấn đề là an toàn.
  const b = await db.examAiGradeBatch.findUnique({ where: { id: batchId }, select: { problems: true } });
  const problems = [
    ...((b?.problems as { answerId: string; code: string }[] | null) ?? []),
    { answerId: o.answerId, code: o.code },
  ];
  await db.examAiGradeBatch.update({
    where: { id: batchId },
    data: {
      ...(o.kind === "failed" ? { failed: { increment: 1 } } : { skipped: { increment: 1 } }),
      // Lần AI trả sai khuôn vẫn tốn token thật.
      ...(o.tokens ? { tokensUsed: { increment: Math.max(0, o.tokens) } } : {}),
      problems: problems as Prisma.InputJsonValue,
    },
  });
}

/** Idempotent: chỉ lần đầu chuyển khỏi `running` mới phát sự kiện. */
export async function finishExamAiGradeBatch(
  batchId: string,
  o: { status: "completed" | "stopped" | "halted"; haltReason?: string },
  db: PrismaClient = prisma,
): Promise<void> {
  await db.$transaction(async (tx) => {
    const r = await tx.examAiGradeBatch.updateMany({
      where: { id: batchId, status: "running" },
      data: { status: o.status, haltReason: o.haltReason ?? null, finishedAt: new Date() },
    });
    if (r.count === 0) return;
    const b = await tx.examAiGradeBatch.findUniqueOrThrow({ where: { id: batchId } });
    const exam = await tx.exam.findUnique({ where: { id: b.examId }, select: { courseId: true } });
    await emitEvent(
      b.startedById,
      LearningEventType.GradingExamBatchCompleted,
      {
        examId: b.examId,
        batchId: b.id,
        total: b.total,
        done: b.done,
        failed: b.failed,
        skipped: b.skipped,
        tokensUsed: b.tokensUsed,
        status: o.status,
        ...(o.haltReason ? { haltReason: o.haltReason } : {}),
      },
      { courseId: exam?.courseId ?? null },
      tx,
    );
  });
}

// ─── Lưu và đọc đề xuất ─────────────────────────────────────────────────────────────────────────────────────

export interface SaveExamAiSuggestionInput {
  answerId: string;
  questionId: string;
  suggestedScore: number;
  reasoning: string;
  rubricHash: string;
  hadRubric: boolean;
  /** Câu trong bài nghi là lời nhắn cho người chấm (null = không thấy). */
  suspectedInstruction?: string | null;
  tokensUsed?: number | null;
  batchId?: string | null;
}

/** Chỉ ghi đề xuất; KHÔNG đụng `manualScore`, `comment`, `needsGrading` hay điểm lượt thi. */
export async function saveExamAnswerAiSuggestion(input: SaveExamAiSuggestionInput, db: PrismaClient = prisma): Promise<void> {
  const data = {
    questionId: input.questionId,
    suggestedScore: input.suggestedScore,
    reasoning: input.reasoning,
    rubricHash: input.rubricHash,
    hadRubric: input.hadRubric,
    suspectedInstruction: input.suspectedInstruction ?? null,
    tokensUsed: input.tokensUsed ?? null,
    batchId: input.batchId ?? null,
  };
  await db.examAnswerAiSuggestion.upsert({
    where: { answerId: input.answerId },
    create: { answerId: input.answerId, ...data },
    update: data,
  });
}

export interface ExamAiSuggestionView {
  answerId: string;
  suggestedScore: number;
  reasoning: string;
  /** Rubric của câu đã đổi sau lần AI chấm này. */
  stale: boolean;
  hadRubric: boolean;
  /** Câu trong bài nghi là lời nhắn cho người chấm; có thì giảng viên phải tự chấm, không chốt hàng loạt. */
  suspectedInstruction: string | null;
  updatedAt: Date;
}

/** Đề xuất lưu trước khi có dấu này thì dò lại ngay từ bài làm, để bài cũ cũng không lọt vào chốt hàng loạt. */
function suspectedIn(stored: string | null, answerJson: unknown): string | null {
  return stored ?? findGradingInstruction(essayAnswerText(answerJson));
}

/** Đề xuất của các bài trong một đề (cho trang chấm). Chỉ người sửa được đề đọc; sinh viên không bao giờ thấy. */
export async function listExamAiSuggestions(
  userId: string,
  examId: string,
  answerIds: string[],
  db: PrismaClient = prisma,
): Promise<Map<string, ExamAiSuggestionView>> {
  await authorize(userId, examId, db);
  const out = new Map<string, ExamAiSuggestionView>();
  if (answerIds.length === 0) return out;
  const rows = await db.examAnswerAiSuggestion.findMany({
    where: { answerId: { in: answerIds }, answer: { attempt: { examId } } },
    select: {
      answerId: true,
      suggestedScore: true,
      reasoning: true,
      rubricHash: true,
      hadRubric: true,
      suspectedInstruction: true,
      updatedAt: true,
      answer: { select: { answerJson: true, question: { select: { config: true } } } },
    },
  });
  for (const r of rows) {
    out.set(r.answerId, {
      answerId: r.answerId,
      suggestedScore: r.suggestedScore,
      reasoning: r.reasoning,
      stale: r.rubricHash !== hashRubric(rubricOfConfig(r.answer.question.config)),
      hadRubric: r.hadRubric,
      suspectedInstruction: suspectedIn(r.suspectedInstruction, r.answer.answerJson),
      updatedAt: r.updatedAt,
    });
  }
  return out;
}

// ─── Chốt theo đề xuất ──────────────────────────────────────────────────────────────────────────────────────

export type ExamAiGradeApplySkipReason = "no_suggestion" | "already_graded" | "stale_rubric" | "suspected_instruction" | "failed";

// `ExamAnswer.comment` (sinh viên thấy) tối đa 5.000 ký tự — xem GradeAnswerInput.
const MAX_COMMENT = 5_000;

/**
 * Chốt theo đề xuất AI cho các bài giảng viên đã chọn. Đi qua `gradeManualExamAnswer` (cùng kiểm quyền, cùng lịch
 * sử chấm, cùng cập nhật điểm lượt thi và sự kiện). Điểm giữ ĐÚNG điểm AI đề xuất; lý do của AI được ghi làm nhận
 * xét cho bài (giao diện nói rõ ở hộp xác nhận). Bài đã chốt, chưa có đề xuất hoặc đề xuất chấm theo rubric cũ thì
 * bỏ qua và nêu lý do. Bài có câu nhắn người chấm cũng bỏ qua: giảng viên phải đọc và chấm riêng.
 */
export async function applyExamAiSuggestions(
  userId: string,
  examId: string,
  answerIds: string[],
  db: PrismaClient = prisma,
): Promise<{ applied: string[]; skipped: { answerId: string; reason: ExamAiGradeApplySkipReason }[] }> {
  await authorize(userId, examId, db);
  const rows = await db.examAnswer.findMany({
    where: { id: { in: answerIds }, attempt: { examId } },
    select: {
      id: true,
      needsGrading: true,
      manualScore: true,
      answerJson: true,
      question: { select: { config: true } },
      aiSuggestion: { select: { suggestedScore: true, reasoning: true, rubricHash: true, suspectedInstruction: true } },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const applied: string[] = [];
  const skipped: { answerId: string; reason: ExamAiGradeApplySkipReason }[] = [];

  for (const id of answerIds) {
    const r = byId.get(id);
    const s = r?.aiSuggestion;
    if (!r || !s) {
      skipped.push({ answerId: id, reason: "no_suggestion" });
      continue;
    }
    if (!r.needsGrading || r.manualScore !== null) {
      skipped.push({ answerId: id, reason: "already_graded" });
      continue;
    }
    if (s.rubricHash !== hashRubric(rubricOfConfig(r.question.config))) {
      skipped.push({ answerId: id, reason: "stale_rubric" });
      continue;
    }
    if (suspectedIn(s.suspectedInstruction, r.answerJson)) {
      skipped.push({ answerId: id, reason: "suspected_instruction" });
      continue;
    }
    try {
      const comment = s.reasoning.trim().slice(0, MAX_COMMENT);
      await gradeManualExamAnswer(
        userId,
        id,
        { manualScore: s.suggestedScore, ...(comment ? { comment } : {}), reason: "Chốt theo đề xuất AI" },
        db,
      );
      applied.push(id);
    } catch {
      skipped.push({ answerId: id, reason: "failed" });
    }
  }
  return { applied, skipped };
}
