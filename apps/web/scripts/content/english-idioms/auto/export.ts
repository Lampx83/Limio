/**
 * Xuất toàn bộ chữ của khoá English Idioms (chỉ đọc), làm đầu vào cho bộ chuyển tiếng Anh tự chạy.
 * Chạy trong container idiom-attach:  npx tsx scripts/content/english-idioms/auto/export.ts > dump.json
 */
import { prisma } from "@feedbackme/db";

async function main() {
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: "english-idioms" }, select: { id: true, title: true, description: true } });
  const modules = await prisma.module.findMany({ where: { courseId: course.id }, orderBy: { orderIndex: "asc" }, select: { id: true, title: true, orderIndex: true, isHidden: true } });
  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    orderBy: [{ module: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    select: {
      id: true, moduleId: true, title: true, description: true, isHidden: true,
      // chỉ hai loại có chữ cần đổi; loại khác có thể mới hơn client trong image
      contentItems: { where: { type: { in: ["richtext", "video"] } }, orderBy: { orderIndex: "asc" }, select: { id: true, type: true, payload: true, isHidden: true } },
    },
  });
  const quizzes = await prisma.quiz.findMany({
    where: { OR: [{ courseId: course.id }, { lessonId: { in: lessons.map((l) => l.id) } }] },
    select: {
      id: true, lessonId: true, title: true, description: true, isHidden: true,
      questions: { orderBy: { orderIndex: "asc" }, select: { id: true, type: true, prompt: true, explanation: true, learningObjective: true, extra: true, options: { orderBy: { orderIndex: "asc" } } } },
    },
  });
  const ids = [...new Set(quizzes.flatMap((q) => q.questions.flatMap((x) => x.options.map((o) => (o as { misconceptionId?: string | null }).misconceptionId))).filter(Boolean))] as string[];
  const misconceptions = await prisma.misconception.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true, description: true } });
  process.stdout.write(JSON.stringify({ course, modules, lessons, quizzes, misconceptions }));
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
