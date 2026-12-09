import { z } from "zod";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, type DubTakeCompletedPayload } from "@feedbackme/shared-types";
import { emitEvent } from "./events";
import { isUserEnrolled } from "./enroll";
import { LearningError } from "./lessons";

/**
 * Lồng tiếng phim nhà Rosie (English Idioms, thầy duyệt làm thử 08/12/2026): phim chạy, đến câu của nhân vật thì tắt tiếng
 * gốc, học viên đọc thay; xong thì xem lại phim với giọng mình.
 *
 * - Bản ghi âm ở lại trong trình duyệt: máy chủ chỉ nhận số đo của lượt, không nhận âm thanh.
 * - Mỗi lượt một event, không chống trùng: làm lại là luyện tập thật.
 * - Chỉ ghi cho người đã ghi danh khoá, để giảng viên xem thử không trộn vào số liệu người học.
 * - Khoá phim hợp lệ do tầng web kiểm (danh sách phim nằm ở apps/web); ở đây chỉ kiểm hình dạng.
 */
export const DubTakeInput = z.object({
  film: z.string().regex(/^[a-z0-9-]{1,48}$/),
  lines: z.number().int().min(1).max(40),
  speakingSec: z.number().min(0).max(600),
  take: z.number().int().min(1).max(500),
});

export async function recordDubTake(
  userId: string,
  courseId: string,
  raw: unknown,
  db: PrismaClient = prisma,
): Promise<void> {
  const parsed = DubTakeInput.safeParse(raw);
  if (!parsed.success) throw new LearningError("validation_failed", parsed.error.flatten());
  if (!(await isUserEnrolled(userId, courseId, db))) throw new LearningError("not_enrolled");

  const payload: DubTakeCompletedPayload = {
    ...parsed.data,
    speakingSec: Math.round(parsed.data.speakingSec * 10) / 10,
  };
  await emitEvent(userId, LearningEventType.DubTakeCompleted, { ...payload }, { courseId }, db);
}
