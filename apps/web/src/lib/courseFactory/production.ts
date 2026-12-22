/** Khoá đang tạo bằng luồng 6 bước: khai báo, dàn bài, chốt thành chương và bài thật. */
import { prisma, Prisma } from "@feedbackme/db";
import { createCourse, createLesson, createModule } from "@feedbackme/core-lms";
import { setTicked } from "@/lib/activeCourse";
import { cleanOutline, lessonCount, type CourseOutline } from "./outline";
import { DEFAULT_ITEMS } from "./queue";

export class ProductionError extends Error {
  constructor(public readonly code: "not_found" | "confirmed" | "empty_outline") {
    super(code);
  }
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function createProduction(
  userId: string,
  input: { title: string; brief: string; sourceName?: string; sourceText?: string },
): Promise<{ courseId: string; slug: string }> {
  const { courseId, slug } = await createCourse(userId, {
    title: input.title,
    description: input.brief
      .split(/\n+/)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join(""),
    personalizationEnabled: false,
  });
  await prisma.courseProduction.create({
    data: { courseId, brief: input.brief, sourceName: input.sourceName, sourceText: input.sourceText },
  });
  // Mỗi khoá mới là một giáo trình: khai luôn để trang Học liệu, ô tích và hàng việc dùng được.
  const key = `course-materials:${slug}`;
  const value = JSON.stringify({ title: input.title, courses: `^${slug}$` });
  await prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
  for (const item of DEFAULT_ITEMS) await setTicked(slug, item, true);
  return { courseId, slug };
}

export async function getProduction(courseId: string) {
  const row = await prisma.courseProduction.findUnique({
    where: { courseId },
    include: {
      course: {
        select: {
          slug: true,
          title: true,
          status: true,
          modules: {
            orderBy: { orderIndex: "asc" },
            select: { title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } } },
          },
        },
      },
    },
  });
  return row && { ...row, outline: cleanOutline(row.outline) };
}

export const listProductions = () =>
  prisma.courseProduction.findMany({
    orderBy: { createdAt: "desc" },
    select: { courseId: true, confirmedAt: true, createdAt: true, course: { select: { title: true, slug: true, status: true } } },
  });

/** Lưu dàn bài đang sửa. Đã chốt thì không đổi nữa (sửa tiếp trong trang soạn khoá). */
export async function saveOutline(courseId: string, raw: unknown): Promise<CourseOutline> {
  const outline = cleanOutline(raw);
  const { count } = await prisma.courseProduction.updateMany({
    where: { courseId, confirmedAt: null },
    data: { outline: outline as unknown as Prisma.InputJsonValue },
  });
  if (!count) throw new ProductionError("confirmed");
  return outline;
}

/** Chốt: tạo chương và bài đúng một lần, kể cả khi bấm hai lần liền. */
export async function confirmOutline(userId: string, courseId: string, raw: unknown): Promise<void> {
  const outline = cleanOutline(raw);
  if (!lessonCount(outline)) throw new ProductionError("empty_outline");
  await prisma.$transaction(
    async (tx) => {
      const { count } = await tx.courseProduction.updateMany({
        where: { courseId, confirmedAt: null },
        data: { confirmedAt: new Date(), outline: outline as unknown as Prisma.InputJsonValue },
      });
      if (!count) return;
      for (const [m, chapter] of outline.chapters.entries()) {
        const { moduleId } = await createModule(userId, courseId, { title: chapter.title, orderIndex: m }, tx);
        for (const [l, title] of chapter.lessons.entries()) {
          await createLesson(userId, moduleId, { title, orderIndex: l }, tx);
        }
      }
    },
    { timeout: 120_000 },
  );
}
