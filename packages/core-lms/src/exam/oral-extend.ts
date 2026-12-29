/**
 * A6 — giảng viên cộng giờ cho buổi vấn đáp AI đang thi (một người hoặc mọi người đang thi).
 *
 * Tách khỏi `attempt-actions.ts` có chủ ý: các hành động ở đó từ chối vấn đáp (buộc nộp sẽ
 * auto-grade 0 điểm). Cộng giờ chỉ đổi `ExamAttempt.durationSec`; lượt hỏi-đáp
 * (runOralExamTurn), cron tự nộp và đồng hồ phía sinh viên đều tính hạn từ cột này.
 */

import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, ORAL_EXTENSION_MINUTES } from "@feedbackme/shared-types";
import { assertCanEditExam } from "../courses/authz";
import { emitEvent } from "../learning/events";
import { ExamError } from "./types";

export type OralExtension = { attemptId: string; durationSec: number; expiresAt: number };

export async function extendOralAttempts(
  actorUserId: string,
  examId: string,
  input: { minutes: number; attemptId?: string },
  db: PrismaClient = prisma,
): Promise<{ extended: OralExtension[] }> {
  const { minutes, attemptId } = input;
  if (!(ORAL_EXTENSION_MINUTES as readonly number[]).includes(minutes)) {
    throw new ExamError("validation_failed", { reason: "minutes_invalid" });
  }
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: { courseId: true, createdById: true, kind: true },
  });
  if (!exam) throw new ExamError("exam_not_found");
  await assertCanEditExam(actorUserId, exam, db);
  if (exam.kind !== "oral") throw new ExamError("exam_not_oral");

  const attempts = await db.examAttempt.findMany({
    where: { examId, ...(attemptId ? { id: attemptId } : { status: "in_progress" }) },
    select: { id: true, userId: true, status: true, startedAt: true, durationSec: true },
  });
  if (attemptId) {
    if (attempts.length === 0) throw new ExamError("attempt_not_found");
    if (attempts[0]!.status !== "in_progress") throw new ExamError("attempt_not_in_progress");
  }

  const extended: OralExtension[] = [];
  for (const a of attempts) {
    const durationSec = await db.$transaction(async (tx) => {
      // Đọc lại trong giao dịch và ghi có điều kiện: hai lần bấm gần nhau không được đè nhau,
      // và lượt vừa bị đóng (sinh viên nộp, cron hết giờ) không được cộng nữa.
      for (let i = 0; i < 3; i++) {
        const cur = await tx.examAttempt.findUniqueOrThrow({
          where: { id: a.id },
          select: { status: true, durationSec: true },
        });
        if (cur.status !== "in_progress") return null;
        // Đã quá hạn mà chưa bị đóng: số phút cộng tính từ lúc bấm, không phải từ hạn cũ.
        const elapsedSec = Math.ceil((Date.now() - a.startedAt.getTime()) / 1000);
        const next = Math.max(cur.durationSec, elapsedSec) + minutes * 60;
        const r = await tx.examAttempt.updateMany({
          where: { id: a.id, status: "in_progress", durationSec: cur.durationSec },
          data: { durationSec: next },
        });
        if (r.count === 0) continue;
        await emitEvent(
          actorUserId,
          LearningEventType.ExamAttemptExtended,
          {
            examId,
            attemptId: a.id,
            learnerUserId: a.userId,
            addedMinutes: minutes,
            newDurationSec: next,
          },
          {
            courseId: exam.courseId,
            eventKey: `exam.attempt.extended:${a.id}:${Date.now()}`,
          },
          tx as unknown as PrismaClient,
        );
        return next;
      }
      return null;
    });
    if (durationSec !== null) {
      extended.push({
        attemptId: a.id,
        durationSec,
        expiresAt: a.startedAt.getTime() + durationSec * 1000,
      });
    }
  }
  if (attemptId && extended.length === 0) throw new ExamError("attempt_not_in_progress");
  return { extended };
}
