/** Xuất (chỉ đọc) toàn bộ nội dung chữ khoá hsk-1-goc: khối nội dung, câu hỏi trắc nghiệm, mô tả bài. Để rà tuổi/nhân vật. */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
async function main() {
  const out = process.argv[2]!;
  const items = await prisma.$queryRawUnsafe<any[]>(`select ci.id, ci.type::text as type, ci.payload, l.title as lesson, m.title as module from "ContentItem" ci join "Lesson" l on l.id=ci."lessonId" join "Module" m on m.id=l."moduleId" join "Course" c on c.id=m."courseId" where c.slug='hsk-1-goc' order by m."orderIndex", l."orderIndex", ci."orderIndex"`);
  const qs = await prisma.$queryRawUnsafe<any[]>(`select q.id, q.type::text as type, q.prompt, q.explanation, q.extra, z.title as quiz, l.title as lesson from "QuizQuestion" q join "Quiz" z on z.id=q."quizId" join "Lesson" l on l.id=z."lessonId" join "Module" m on m.id=l."moduleId" join "Course" c on c.id=m."courseId" where c.slug='hsk-1-goc'`);
  const les = await prisma.$queryRawUnsafe<any[]>(`select l.id, l.title, l.description, m.title as module from "Lesson" l join "Module" m on m.id=l."moduleId" join "Course" c on c.id=m."courseId" where c.slug='hsk-1-goc'`);
  writeFileSync(out, JSON.stringify({ items, qs, les }));
  console.log("items", items.length, "questions", qs.length, "lessons", les.length);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
