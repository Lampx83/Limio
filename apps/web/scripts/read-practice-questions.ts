/** Chỉ đọc: câu hỏi của các khối bài luyện trong một module (qua đề ẩn của khối). tsx --env-file=<env> scripts/read-practice-questions.ts <moduleId> <out.json> */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
const [id, out] = process.argv.slice(2);
async function main() {
  const rows = await prisma.$queryRaw<{ lesson: string; item: string; o: number; title: string; qo: number; type: string; prompt: string; config: unknown; pt: string | null }[]>`
    SELECT l.title AS lesson, ci.id AS item, ci."orderIndex" AS o, e.title AS title, q."orderInExam" AS qo, q."type"::text AS type, q.prompt, q.config, q."passageId" AS pt
    FROM "ContentItem" ci JOIN "Lesson" l ON l.id = ci."lessonId" JOIN "Exam" e ON e."ownerContentItemId" = ci.id JOIN "ExamQuestion" q ON q."examId" = e.id
    WHERE l."moduleId" = ${id!} ORDER BY l."orderIndex", ci."orderIndex", q."orderInExam"`;
  writeFileSync(out!, JSON.stringify(rows, null, 1));
  console.log(rows.length, "câu");
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
