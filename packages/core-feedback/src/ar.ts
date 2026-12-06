import { prisma, type Prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, type ArTargetFoundPayload } from "@feedbackme/shared-types";
import { accessOf } from "./palace";

/** Ống kính AR (docs/tieu-chi/ar-sach.md): ghi việc người học soi trúng một thành ngữ. Không XP, không đụng hồ sơ kỹ năng. */

export class ArError extends Error {
  readonly name = "ArError";
  constructor(public readonly code: "validation_failed" | "not_enrolled" | "not_found") {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export async function recordArFind(
  userId: string,
  courseId: string,
  input: { lessonId?: unknown; itemId?: unknown; film?: unknown },
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<void> {
  const { lessonId, itemId, film } = input;
  if (!id(lessonId) || !id(itemId) || typeof film !== "boolean") throw new ArError("validation_failed");
  const access = await accessOf(userId, courseId, now, db);
  if (!access.enrolled) throw new ArError("not_enrolled");
  const blocks = access.published
    ? await db.contentItem.findMany({
        where: { lessonId, type: "vocab_list", isHidden: false, lesson: { isHidden: false, isLocked: false, module: { courseId, isHidden: false, isLocked: false } } },
        select: { payload: true },
      })
    : [];
  const known = blocks.some((b) => {
    const items = (b.payload as { items?: unknown } | null)?.items;
    return Array.isArray(items) && items.some((i) => (i as { id?: unknown } | null)?.id === itemId);
  });
  if (!known) throw new ArError("not_found");
  const payload: ArTargetFoundPayload = { courseId, lessonId, itemId, film };
  // Một dòng cho mỗi (người học, thành ngữ, ngày): soi lại trong ngày không ghi thêm.
  const day = now.toISOString().slice(0, 10);
  await db.learningEvent.createMany({
    data: [{ userId, courseId, eventType: LearningEventType.ArTargetFound, eventKey: `${LearningEventType.ArTargetFound}:${userId}:${itemId}:${day}`, occurredAt: now, payload: payload as unknown as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
}
