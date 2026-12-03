/** Chỉ đọc: cấu trúc module/bài/khối (kèm loại khối) của một khoá. tsx --env-file=<env> scripts/read-hsk1-structure.ts <slug> <out.json> */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
const [slug, out] = process.argv.slice(2);
async function main() {
  const c = await prisma.course.findUnique({ where: { slug: slug! }, select: { id: true } });
  if (!c) throw new Error("no course");
  const mods = await prisma.module.findMany({ where: { courseId: c.id }, orderBy: { orderIndex: "asc" }, select: { id: true, title: true, orderIndex: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true, orderIndex: true } } } });
  const types = await prisma.$queryRaw<{ id: string; lessonId: string; orderIndex: number; t: string }[]>`SELECT ci.id, ci."lessonId", ci."orderIndex", ci."type"::text AS t FROM "ContentItem" ci JOIN "Lesson" l ON l.id = ci."lessonId" JOIN "Module" m ON m.id = l."moduleId" WHERE m."courseId" = ${c.id} ORDER BY ci."orderIndex"`;
  for (const m of mods) for (const l of m.lessons) (l as any).contentItems = types.filter((x) => x.lessonId === l.id).map((x) => ({ id: x.id, type: x.t, orderIndex: x.orderIndex }));
  writeFileSync(out!, JSON.stringify(mods, null, 1));
  console.log(mods.length, "module");
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
