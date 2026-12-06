/**
 * Nhắc ôn thẻ từ vựng qua email. Mặc định TẮT: chỉ người học tự bật mới nhận, chỉ khi hôm đó có thẻ đến hạn, tối đa
 * một thư mỗi ngày (giờ VN). Việc gửi thư do tầng web đưa vào (`send`), module này không gọi sang core-lms.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { FlashcardError, getFlashcardStats } from "./flashcards";
import { vnDayStart } from "./flashcardSrs";

export interface DueReviewReminder {
  enrollmentId: string;
  userId: string;
  courseId: string;
  dueCount: number;
  email: string;
  displayName: string;
  courseTitle: string;
  courseSlug: string;
  courseLanguage: string;
  organizationId: string | null;
}

export type ReviewReminderSource = "settings" | "email_link";

async function toggle(enrollmentId: string, enabled: boolean, source: ReviewReminderSource, now: Date, db: PrismaClient) {
  await db.$transaction(async (tx) => {
    // Điều kiện nằm trong câu cập nhật để bấm đúp không ghi hai sự kiện.
    const changed = await tx.enrollment.updateMany({
      where: { id: enrollmentId, reviewReminderOptInAt: enabled ? null : { not: null } },
      data: { reviewReminderOptInAt: enabled ? now : null },
    });
    if (changed.count === 0) return;
    const { userId, courseId } = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: { userId: true, courseId: true },
    });
    await tx.learningEvent.create({
      data: {
        userId,
        courseId,
        eventType: enabled ? LearningEventType.FlashcardReminderEnabled : LearningEventType.FlashcardReminderDisabled,
        payload: { enrollmentId, courseId, source },
      },
    });
  });
}

const enrollmentOf = (userId: string, courseId: string, db: PrismaClient) =>
  db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, reviewReminderOptInAt: true },
  });

export async function getReviewReminder(userId: string, courseId: string, db: PrismaClient = prisma): Promise<boolean> {
  return !!(await enrollmentOf(userId, courseId, db))?.reviewReminderOptInAt;
}

export async function setReviewReminder(
  userId: string,
  courseId: string,
  enabled: boolean,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<void> {
  const enrollment = await enrollmentOf(userId, courseId, db);
  if (!enrollment) throw new FlashcardError("not_enrolled");
  await toggle(enrollment.id, enabled, "settings", now, db);
}

/** Mã của đường dẫn "tắt nhắc ôn" trong thư: tắt được mà không cần đăng nhập, và chỉ tắt đúng lượt ghi danh đó. */
export function reviewReminderToken(enrollmentId: string, secret: string): string {
  return createHmac("sha256", secret).update(`review-reminder:${enrollmentId}`).digest("base64url");
}

function validToken(enrollmentId: string, token: string, secret: string): boolean {
  if (!secret) return false;
  const expected = Buffer.from(reviewReminderToken(enrollmentId, secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Cho trang "tắt nhắc ôn" mở từ thư: mã sai thì không cho biết gì. */
export async function getReviewReminderByToken(
  enrollmentId: string,
  token: string,
  secret: string,
  db: PrismaClient = prisma,
): Promise<{ courseTitle: string; courseLanguage: string; enabled: boolean } | null> {
  if (!validToken(enrollmentId, token, secret)) return null;
  const e = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { reviewReminderOptInAt: true, course: { select: { title: true, language: true } } },
  });
  return e && { courseTitle: e.course.title, courseLanguage: e.course.language, enabled: !!e.reviewReminderOptInAt };
}

export async function disableReviewReminderByToken(
  enrollmentId: string,
  token: string,
  secret: string,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<boolean> {
  if (!validToken(enrollmentId, token, secret)) return false;
  await toggle(enrollmentId, false, "email_link", now, db);
  return true;
}

/**
 * Một lượt gửi (cron hằng ngày). Giành lượt trong DB trước khi gửi để hai lượt chạy chồng nhau không gửi trùng; gửi
 * lỗi thì trả lại lượt để lần sau gửi tiếp. `send` trả false hoặc ném lỗi = chưa gửi được.
 */
export async function sendDueReviewReminders(
  send: (reminder: DueReviewReminder) => Promise<boolean>,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<{ sent: number; failed: number }> {
  const today = vnDayStart(now);
  const notYetToday = [{ reviewReminderSentAt: null }, { reviewReminderSentAt: { lt: today } }];
  const optedIn = await db.enrollment.findMany({
    where: {
      reviewReminderOptInAt: { not: null },
      status: "active",
      course: { status: "published" },
      AND: [{ OR: [{ accessExpiresAt: null }, { accessExpiresAt: { gt: now } }] }, { OR: notYetToday }],
    },
    select: {
      id: true,
      userId: true,
      courseId: true,
      reviewReminderSentAt: true,
      user: { select: { email: true, displayName: true } },
      course: { select: { title: true, slug: true, language: true, organizationId: true } },
    },
  });

  const result = { sent: 0, failed: 0 };
  for (const e of optedIn) {
    try {
      const { dueToday } = await getFlashcardStats(e.userId, e.courseId, now, db);
      if (dueToday === 0) continue;
      const claim = await db.enrollment.updateMany({
        where: { id: e.id, reviewReminderOptInAt: { not: null }, OR: notYetToday },
        data: { reviewReminderSentAt: now },
      });
      if (claim.count === 0) continue;
      const delivered = await send({
        enrollmentId: e.id,
        userId: e.userId,
        courseId: e.courseId,
        dueCount: dueToday,
        email: e.user.email,
        displayName: e.user.displayName,
        courseTitle: e.course.title,
        courseSlug: e.course.slug,
        courseLanguage: e.course.language,
        organizationId: e.course.organizationId,
      }).catch(() => false);
      if (!delivered) {
        await db.enrollment.update({ where: { id: e.id }, data: { reviewReminderSentAt: e.reviewReminderSentAt } });
        result.failed += 1;
        continue;
      }
      result.sent += 1;
      await db.learningEvent.create({
        data: {
          userId: e.userId,
          courseId: e.courseId,
          eventType: LearningEventType.FlashcardReminderSent,
          eventKey: `${LearningEventType.FlashcardReminderSent}:${e.id}:${today.toISOString()}`,
          payload: { enrollmentId: e.id, courseId: e.courseId, dueCount: dueToday },
        },
      });
    } catch (err) {
      // Một người lỗi không chặn người khác.
      console.error("[flashcard-reminder]", e.id, err);
      result.failed += 1;
    }
  }
  return result;
}
