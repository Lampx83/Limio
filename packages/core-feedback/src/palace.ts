import { createHash } from "node:crypto";
import { prisma, type Prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, type PalaceItemRecalledPayload, type PalaceItemsAssignedPayload } from "@feedbackme/shared-types";

/**
 * «Nhà 3D của Rosie» (docs/tieu-chi/nha-3d.md): thử nghiệm phương pháp nơi chốn trên Book 1. Mỗi bài là một phòng; NỬA
 * số thành ngữ của bài (chia cố định theo người học) được treo trong phòng, nửa kia không, để so tỉ lệ nhớ sau một tuần
 * bằng chính lượt ôn thẻ. Không XP, không đụng hồ sơ kỹ năng.
 */

export const PALACE_RETENTION_DAYS = 7;
const DAY_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PalaceError extends Error {
  readonly name = "PalaceError";
  constructor(public readonly code: "not_enrolled" | "not_in_palace" | "validation_failed") {
    super(code);
  }
}

export interface PalaceLocus {
  itemId: string;
  term: string;
  meaning: string;
  audioUrl?: string;
  imageUrl?: string;
}
export interface PalaceRoom {
  lessonId: string;
  title: string;
  loci: PalaceLocus[];
}

/** Nửa (làm tròn lên) số mục, chọn theo băm của (người học, mục): cố định, không phụ thuộc thứ tự truyền vào. */
export function placedItems(userId: string, itemIds: string[]): string[] {
  const key = (id: string) => createHash("sha256").update(`palace-1:${userId}:${id}`).digest("hex");
  return [...itemIds].sort((a, b) => key(a).localeCompare(key(b))).slice(0, Math.ceil(itemIds.length / 2));
}

const asRec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);
const plain = (s: string) => s.replace(/^\s*illustration:\s*/i, "").trim().toLowerCase();
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];

/** Hình của từng thành ngữ trong văn bản bài: `alt` là tên thành ngữ. Chỉ nhận hình của kho bài học. */
function picturesOf(html: string, into: Map<string, string>) {
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = attr(tag, "src");
    const alt = attr(tag, "alt");
    if (src?.startsWith("/api/lesson-media/") && alt && !into.has(plain(alt))) into.set(plain(alt), src);
  }
}

export async function accessOf(userId: string, courseId: string, now: Date, db: PrismaClient) {
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { accessExpiresAt: true, course: { select: { status: true } } },
  });
  if (!enrollment || (enrollment.accessExpiresAt && enrollment.accessExpiresAt <= now)) return { enrolled: false, published: false };
  return { enrolled: true, published: enrollment.course.status === "published" };
}

/** Các phòng của Book 1 (chương đầu đang mở), chỉ gồm bức được treo cho người này. */
async function roomsOf(userId: string, courseId: string, db: PrismaClient) {
  const book = await db.module.findFirst({
    where: { courseId, isHidden: false, isLocked: false },
    orderBy: { orderIndex: "asc" },
    select: {
      lessons: {
        where: { isHidden: false, isLocked: false },
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          title: true,
          contentItems: { where: { isHidden: false, type: { in: ["vocab_list", "richtext"] } }, orderBy: { orderIndex: "asc" }, select: { type: true, payload: true } },
        },
      },
    },
  });
  const rooms: (PalaceRoom & { held: string[] })[] = [];
  for (const lesson of book?.lessons ?? []) {
    const pictures = new Map<string, string>();
    const items: PalaceLocus[] = [];
    for (const block of lesson.contentItems) {
      const payload = asRec(block.payload);
      if (block.type === "richtext") picturesOf(str(payload.html) ?? "", pictures);
      else
        for (const raw of Array.isArray(payload.items) ? payload.items : []) {
          const it = asRec(raw);
          const itemId = str(it.id);
          const term = str(it.term);
          const meaning = str(it.meaning);
          if (itemId && term && meaning) items.push({ itemId, term, meaning, ...(str(it.audioUrl) ? { audioUrl: str(it.audioUrl) } : {}) });
        }
    }
    if (items.length < 2) continue;
    const placed = new Set(placedItems(userId, items.map((i) => i.itemId)));
    rooms.push({
      lessonId: lesson.id,
      title: lesson.title,
      loci: items.filter((i) => placed.has(i.itemId)).map((i) => {
        const imageUrl = pictures.get(plain(i.term));
        return imageUrl ? { ...i, imageUrl } : i;
      }),
      held: items.filter((i) => !placed.has(i.itemId)).map((i) => i.itemId),
    });
  }
  return rooms;
}

export async function openPalace(userId: string, courseId: string, now: Date = new Date(), db: PrismaClient = prisma): Promise<{ enrolled: boolean; rooms: PalaceRoom[] }> {
  const access = await accessOf(userId, courseId, now, db);
  if (!access.published) return { enrolled: access.enrolled, rooms: [] };
  const rooms = await roomsOf(userId, courseId, db);
  if (rooms.length > 0)
    // skipDuplicates + khoá theo bài: chỉ lần đầu người học thấy phòng đó mới ghi.
    await db.learningEvent.createMany({
      data: rooms.map((r) => {
        const payload: PalaceItemsAssignedPayload = { courseId, lessonId: r.lessonId, placed: r.loci.map((l) => l.itemId), held: r.held };
        return { userId, courseId, eventType: LearningEventType.PalaceItemsAssigned, eventKey: `${LearningEventType.PalaceItemsAssigned}:${userId}:${r.lessonId}`, occurredAt: now, payload: payload as unknown as Prisma.InputJsonValue };
      }),
      skipDuplicates: true,
    });
  return { enrolled: true, rooms: rooms.map(({ lessonId, title, loci }) => ({ lessonId, title, loci })) };
}

export async function recordPalaceRecall(
  userId: string,
  courseId: string,
  input: { itemId?: unknown; remembered?: unknown; recallId?: unknown },
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<void> {
  const { itemId, remembered, recallId } = input;
  if (typeof itemId !== "string" || typeof remembered !== "boolean" || typeof recallId !== "string" || !UUID.test(recallId)) {
    throw new PalaceError("validation_failed");
  }
  const access = await accessOf(userId, courseId, now, db);
  if (!access.enrolled) throw new PalaceError("not_enrolled");
  const room = access.published ? (await roomsOf(userId, courseId, db)).find((r) => r.loci.some((l) => l.itemId === itemId)) : undefined;
  if (!room) throw new PalaceError("not_in_palace");
  const payload: PalaceItemRecalledPayload = { courseId, lessonId: room.lessonId, itemId, remembered };
  await db.learningEvent.createMany({
    data: [{ userId, courseId, eventType: LearningEventType.PalaceItemRecalled, eventKey: `${LearningEventType.PalaceItemRecalled}:${userId}:${recallId}`, occurredAt: now, payload: payload as unknown as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
}

export interface PalaceArm {
  reviewed: number;
  remembered: number;
}

/**
 * So hai nhóm: với mỗi (người học, thành ngữ đã chia nhóm), lấy lượt ôn thẻ ĐẦU TIÊN sau ít nhất `days` ngày kể từ lúc
 * chia; nhớ = không bấm «quên» (again). Thành ngữ không được ôn lại sau mốc thì không tính.
 */
export async function palaceRetention(courseId: string, days = PALACE_RETENTION_DAYS, db: PrismaClient = prisma) {
  const assigned = await db.learningEvent.findMany({ where: { courseId, eventType: LearningEventType.PalaceItemsAssigned }, select: { userId: true, occurredAt: true, payload: true } });
  const userIds = [...new Set(assigned.map((a) => a.userId).filter((u): u is string => !!u))];
  const reviews = await db.learningEvent.findMany({
    where: { courseId, eventType: LearningEventType.FlashcardReviewed, userId: { in: userIds } },
    orderBy: { occurredAt: "asc" },
    select: { userId: true, occurredAt: true, payload: true },
  });
  const byCard = new Map<string, { at: number; rating: unknown }[]>();
  for (const r of reviews) {
    const p = asRec(r.payload);
    const key = `${r.userId}:${p.itemId}`;
    const list = byCard.get(key) ?? [];
    list.push({ at: r.occurredAt.getTime(), rating: p.rating });
    byCard.set(key, list);
  }
  const arms: { placed: PalaceArm; held: PalaceArm } = { placed: { reviewed: 0, remembered: 0 }, held: { reviewed: 0, remembered: 0 } };
  const learners = new Set<string>();
  for (const a of assigned) {
    const p = a.payload as unknown as PalaceItemsAssignedPayload;
    const from = a.occurredAt.getTime() + days * DAY_MS;
    for (const arm of ["placed", "held"] as const)
      for (const itemId of p[arm]) {
        const first = byCard.get(`${a.userId}:${itemId}`)?.find((r) => r.at >= from);
        if (!first) continue;
        arms[arm].reviewed += 1;
        if (first.rating !== "again") arms[arm].remembered += 1;
        learners.add(a.userId!);
      }
  }
  return { learners: learners.size, ...arms };
}
