/** Chỉ đọc: in ra mọi <img> trong khối richtext của một khoá (chương, bài, src, alt) dạng JSON.
 *  tsx --env-file=<env> scripts/list-course-images.ts <slug> <out.json> */
import { writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
const [slug, out] = process.argv.slice(2);
async function main() {
  const course = await prisma.course.findUnique({ where: { slug: slug! }, select: { id: true } });
  if (!course) throw new Error("no course");
  const mods = await prisma.module.findMany({ where: { courseId: course.id }, select: { title: true, lessons: { select: { title: true, contentItems: { where: { type: "richtext" }, select: { id: true, payload: true } } } } } });
  const rows: unknown[] = [];
  for (const m of mods) for (const l of m.lessons) for (const ci of l.contentItems) {
    const html = String((ci.payload as { html?: string }).html ?? "");
    for (const mm of html.matchAll(/<img\b[^>]*>/g)) {
      const src = /src="([^"]*)"/.exec(mm[0])?.[1];
      const alt = /alt="([^"]*)"/.exec(mm[0])?.[1];
      rows.push({ module: m.title, lesson: l.title, item: ci.id, src, alt });
    }
  }
  writeFileSync(out!, JSON.stringify(rows, null, 1));
  console.log(rows.length, "ảnh");
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
