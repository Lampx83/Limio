import { unstable_cache } from "next/cache";
import { cache } from "react";
import { prisma } from "@feedbackme/db";
import { parseBookIdiom } from "./idiomsBookParse";
import { idiomsBookLessons, idiomsBookTitle } from "./idiomsBooks";
import type { BookLesson, IdiomsBook } from "./idiomsBookSeo";
import { IDIOMS_SLUG } from "./idiomsLanding";

/**
 * Đọc nội dung công khai của một Book từ chính các bài học của khoá (cùng nguồn với trang thẻ flashcard và sách lật), nên sửa
 * bài trên web là trang SEO đổi theo, không có bản chép thứ hai để lệch. Chỉ lấy bài đã đăng và không ẩn (khoá `published`, bài và
 * module không ẩn); khối richtext ẩn cũng bỏ.
 *
 * Nhớ đệm theo từng Book (30 cụm ≈ vài chục KB): nhớ cả 36 Book một khoá thì vượt giới hạn 2 MB của bộ nhớ đệm dữ liệu Next.
 */
async function loadBook(n: number): Promise<IdiomsBook | null> {
  const refs = idiomsBookLessons(n);
  if (!refs.length) return null;
  const ids = refs.map((r) => r.lessonId);
  const [lessons, items] = await Promise.all([
    prisma.lesson.findMany({
      where: { id: { in: ids }, isHidden: false, module: { isHidden: false, course: { slug: IDIOMS_SLUG, status: "published" } } },
      select: { id: true, title: true, updatedAt: true },
    }),
    prisma.contentItem.findMany({
      where: { type: "richtext", isHidden: false, lessonId: { in: ids } },
      orderBy: { orderIndex: "asc" },
      select: { lessonId: true, payload: true },
    }),
  ]);
  const out: BookLesson[] = [];
  for (const ref of refs) {
    const lesson = lessons.find((l) => l.id === ref.lessonId);
    if (!lesson) continue;
    const html = items.filter((i) => i.lessonId === ref.lessonId).map((i) => (i.payload as { html?: string } | null)?.html ?? "").join("");
    const idioms = ref.anchors.flatMap((anchor) => parseBookIdiom(html, anchor) ?? []);
    if (!idioms.length) continue;
    out.push({ lesson: ref.lesson, lessonId: lesson.id, title: lesson.title, updatedAt: new Date(lesson.updatedAt).toISOString(), idioms });
  }
  if (!out.length) return null;
  const latest = Math.max(...out.map((l) => new Date(l.updatedAt).getTime()));
  return { n, title: idiomsBookTitle(n), updatedAt: new Date(latest).toISOString(), lessons: out };
}

const cached = (n: number) => unstable_cache(() => loadBook(n), ["idioms-book-public", String(n)], { revalidate: 3600, tags: ["idioms-books"] })();

/** Một Book công khai (null nếu không có Book đó hoặc khoá chưa đăng). `cache` của React: metadata và trang cùng một lần dựng chỉ hỏi một lần. */
export const getIdiomsBook = cache(async (n: number): Promise<IdiomsBook | null> => cached(n));
