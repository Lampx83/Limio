import { prisma } from "@feedbackme/db";
import { cardsOf, headingIndex, type Heading } from "./courseFind";

const MINUTES = 5;
const cache = new Map<string, { at: number; index: Promise<Heading[]> }>();

/** Chỉ bài học viên mở được: chương và bài đang hiện, không khoá, khối đang hiện. */
const openLesson = (courseId: string) => ({ isHidden: false, isLocked: false, module: { courseId, isHidden: false, isLocked: false } });

const record = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

async function load(courseId: string): Promise<Heading[]> {
  const lessons = await prisma.lesson.findMany({
    where: openLesson(courseId),
    orderBy: [{ module: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    select: { id: true, title: true, contentItems: { where: { type: { in: ["richtext", "vocab_list"] }, isHidden: false }, orderBy: { orderIndex: "asc" }, select: { type: true, payload: true } } },
  });
  return headingIndex(
    lessons.map((l) => ({
      id: l.id,
      title: l.title,
      html: l.contentItems.filter((c) => c.type === "richtext").map((c) => String(record(c.payload).html ?? "")),
      cards: l.contentItems.filter((c) => c.type === "vocab_list").flatMap((c) => cardsOf(c.payload)),
    })),
  );
}

/** Mục lục tìm kiếm của khoá, giữ trong bộ nhớ vài phút để mỗi phím gõ không đọc lại cả khoá. */
export function courseHeadings(courseId: string, now = Date.now()): Promise<Heading[]> {
  const hit = cache.get(courseId);
  if (hit && now - hit.at < MINUTES * 60_000) return hit.index;
  const index = load(courseId).catch((e) => {
    cache.delete(courseId);
    throw e;
  });
  cache.set(courseId, { at: now, index });
  return index;
}

/** Khoá có từ điển khi bài có bảng từ vựng, hoặc là khoá dạy theo thành ngữ (nhiều bài có neo «muc-bon-thanh-ngu» do công cụ dựng bài đặt). */
export async function hasDictionary(courseId: string): Promise<boolean> {
  const lesson = openLesson(courseId);
  const [lists, idioms] = await Promise.all([
    prisma.contentItem.count({ where: { type: "vocab_list", isHidden: false, lesson } }),
    prisma.contentItem.count({ where: { type: "richtext", isHidden: false, lesson, payload: { path: ["html"], string_contains: 'id="muc-bon-thanh-ngu"' } } }),
  ]);
  return lists >= 2 || idioms >= 10;
}
