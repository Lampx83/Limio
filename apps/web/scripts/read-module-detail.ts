/** Chỉ đọc: tiêu đề, giờ tạo và chữ thuần của các khối trong một module. tsx --env-file=<env> scripts/read-module-detail.ts <moduleId> <out.json> */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
const [id, out] = process.argv.slice(2);
async function main() {
  const m = await prisma.module.findUnique({ where: { id: id! }, select: { id: true, title: true, createdAt: true, lessons: { select: { id: true, title: true, createdAt: true, description: true } } } });
  const rows = await prisma.$queryRaw<{ id: string; t: string; o: number; c: Date; p: unknown }[]>`SELECT ci.id, ci."type"::text AS t, ci."orderIndex" AS o, ci."createdAt" AS c, ci.payload AS p FROM "ContentItem" ci JOIN "Lesson" l ON l.id = ci."lessonId" WHERE l."moduleId" = ${id!} ORDER BY ci."orderIndex"`;
  writeFileSync(out!, JSON.stringify({ m, rows }, null, 1));
  console.log(m?.title, m?.createdAt, rows.length);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
