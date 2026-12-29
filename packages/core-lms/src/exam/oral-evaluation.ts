import { z } from "zod";
import { prisma, type OralExamEvaluation, type OralExamTurn, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, ORAL_SCORE_SOURCES } from "@feedbackme/shared-types";
import { assertCanEditExam } from "../courses/authz";
import { emitEvent } from "../learning/events";
import { ExamError } from "./types";

// A6.4 — GV xem/duyệt điểm AI đề xuất cho 1 buổi vấn đáp đã kết thúc. AI chỉ
// ĐỀ XUẤT (xem generateOralExamEvaluation ở core-feedback) — điểm chỉ có
// hiệu lực sau khi GV gọi submitOralEvaluation dưới đây.

async function loadOralAttemptForGrading(attemptId: string, db: PrismaClient) {
  const attempt = await db.examAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      status: true,
      exam: { select: { id: true, kind: true, courseId: true, createdById: true } },
      oralEvaluation: { select: { aiSuggestedScore: true, aiSummary: true, instructorScore: true } },
    },
  });
  if (!attempt) throw new ExamError("attempt_not_found");
  if (attempt.exam.kind !== "oral") throw new ExamError("exam_not_oral");
  // "graded" cho phép GV sửa lại quyết định trước đó — không khoá vĩnh viễn.
  // "auto_submitted" — cron hết giờ đóng buổi thi thay vì học viên tự kết
  // thúc; vẫn là buổi đã xong, chấm được như "submitted".
  if (
    attempt.status !== "submitted" &&
    attempt.status !== "auto_submitted" &&
    attempt.status !== "graded"
  ) {
    throw new ExamError("attempt_not_submitted");
  }
  return attempt;
}

export interface OralAttemptGradingView {
  evaluation: OralExamEvaluation | null;
  turns: OralExamTurn[];
}

/** GV xem lại toàn bộ transcript + điểm AI đề xuất (nếu đã sinh) để chấm. */
export async function getOralEvaluation(
  actorUserId: string,
  attemptId: string,
  db: PrismaClient = prisma,
): Promise<OralAttemptGradingView> {
  const attempt = await loadOralAttemptForGrading(attemptId, db);
  await assertCanEditExam(actorUserId, attempt.exam, db);
  const [evaluation, turns] = await Promise.all([
    db.oralExamEvaluation.findUnique({ where: { attemptId } }),
    db.oralExamTurn.findMany({ where: { attemptId }, orderBy: { createdAt: "asc" } }),
  ]);
  return { evaluation, turns };
}

const MAX_NOTES = 5_000;

const SubmitOralEvaluationInput = z.object({
  score: z.number().min(0).max(100),
  notes: z.string().max(MAX_NOTES).trim().optional(),
  /** Cách ra điểm, để đo. Vắng = sự kiện không mang trường đo nào. */
  decision: z
    .object({
      source: z.enum(ORAL_SCORE_SOURCES),
      aiScoreShownAt: z.string().datetime().nullish(),
      aiScoreUsedAt: z.string().datetime().nullish(),
      batchId: z.string().uuid().optional(),
    })
    .optional(),
});

/** So với bản tóm tắt đã cắt đúng như chốt hàng loạt cắt, để tóm tắt dài không thành "other". */
function notesSource(notes: string | undefined, aiSummary: string | null | undefined): "ai_summary" | "other" | "none" {
  if (!notes) return "none";
  return notes === aiSummary?.trim().slice(0, MAX_NOTES).trim() ? "ai_summary" : "other";
}

/**
 * GV chốt điểm cuối cùng — trùng với điểm AI đề xuất thì status="approved",
 * khác (hoặc AI chưa từng đề xuất) thì "overridden". Đây là điểm DUY NHẤT
 * có ý nghĩa với sinh viên; aiSuggestedScore chỉ để tham khảo nội bộ GV.
 */
export async function submitOralEvaluation(
  actorUserId: string,
  attemptId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<void> {
  const attempt = await loadOralAttemptForGrading(attemptId, db);
  await assertCanEditExam(actorUserId, attempt.exam, db);
  const parsed = SubmitOralEvaluationInput.safeParse(rawInput);
  if (!parsed.success) throw new ExamError("validation_failed", parsed.error.flatten());
  const { score, notes, decision } = parsed.data;

  const aiScore = attempt.oralEvaluation?.aiSuggestedScore ?? null;
  const status = aiScore !== null && score === aiScore ? "approved" : "overridden";
  const gradedAt = new Date();

  await db.$transaction([
    db.oralExamEvaluation.upsert({
      where: { attemptId },
      create: {
        attemptId,
        instructorScore: score,
        instructorNotes: notes ?? null,
        status,
        gradedById: actorUserId,
        gradedAt,
      },
      update: {
        instructorScore: score,
        instructorNotes: notes ?? null,
        status,
        gradedById: actorUserId,
        gradedAt,
      },
    }),
    db.examAttempt.update({ where: { id: attemptId }, data: { status: "graded" } }),
  ]);

  // Không dùng eventKey — GV sửa điểm lại là 1 hành động chấm mới, có ý
  // nghĩa riêng, không phải retry của lần chấm trước.
  await emitEvent(
    actorUserId,
    LearningEventType.ExamOralEvaluationGraded,
    {
      examId: attempt.exam.id,
      attemptId,
      instructorScore: score,
      status,
      ...(decision && {
        scoreSource: decision.source,
        aiScoreAtDecision: aiScore,
        previousScore: attempt.oralEvaluation?.instructorScore ?? null,
        aiScoreShownAt: decision.aiScoreShownAt ?? null,
        aiScoreUsedAt: decision.aiScoreUsedAt ?? null,
        notesSource: notesSource(notes, attempt.oralEvaluation?.aiSummary),
        ...(decision.batchId && { batchId: decision.batchId }),
      }),
    },
    { courseId: attempt.exam.courseId },
    db,
  );
}

/**
 * Ghi lần đầu một giảng viên thấy một điểm AI trên màn hình chấm. AI chấm lại ra điểm khác thì tính là lần thấy mới.
 */
export async function recordOralAiScoreViewed(
  actorUserId: string,
  attemptId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const attempt = await loadOralAttemptForGrading(attemptId, db);
  await assertCanEditExam(actorUserId, attempt.exam, db);
  const aiSuggestedScore = attempt.oralEvaluation?.aiSuggestedScore ?? null;
  if (aiSuggestedScore === null) return;
  await emitEvent(
    actorUserId,
    LearningEventType.ExamOralEvaluationAiScoreViewed,
    { examId: attempt.exam.id, attemptId, aiSuggestedScore },
    { courseId: attempt.exam.courseId, eventKey: `oral-ai-viewed:${attemptId}:${actorUserId}:${aiSuggestedScore}` },
    db,
  );
}
