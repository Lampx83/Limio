import { prisma } from "@feedbackme/db";
import { headingIndex, type Heading } from "./courseFind";

const MINUTES = 5;
const cache = new Map<string, { at: number; index: Promise<Heading[]> }>();

/** Chỉ bài học viên mở được: chương và bài đang hiện, không khoá, khối đang hiện. */
const openLesson = (courseId: string) => ({ isHidden: false, isLocked: false, module: { courseId, isHidden: false, isLocked: false } });

async function load(courseId: string): Promise<Heading[]> {
  const lessons = await prisma.lesson.findMany({
    where: openLesson(courseId),
    orderBy: [{ module: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    select: { id: true, title: true, contentItems: { where: { type: "richtext", isHidden: false }, orderBy: { orderIndex: "asc" }, select: { payload: true } } },
  });
  return headingIndex(lessons.map((l) => ({ id: l.id, title: l.title, html: l.contentItems.map((c) => String((c.payload as { html?: unknown }).html ?? "")) })));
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

/** Ô tìm chỉ hiện ở khoá dạy theo thành ngữ: nhiều bài có phần liệt kê thành ngữ (neo «muc-bon-thanh-ngu» do công cụ dựng bài đặt). */
export async function hasCourseFind(courseId: string): Promise<boolean> {
  const lessons = await prisma.contentItem.count({
    where: { type: "richtext", isHidden: false, lesson: openLesson(courseId), payload: { path: ["html"], string_contains: 'id="muc-bon-thanh-ngu"' } },
  });
  return lessons >= 10;
}
