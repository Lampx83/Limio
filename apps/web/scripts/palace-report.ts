/**
 * So tỉ lệ nhớ sau ít nhất 7 ngày giữa thành ngữ có treo trong «nhà 3D» và thành ngữ không treo (docs/tieu-chi/nha-3d.md).
 * Chỉ đọc.  npx tsx scripts/palace-report.ts <slug khoá> [số ngày]
 */
import { prisma } from "@feedbackme/db";
import { palaceRetention } from "@feedbackme/core-feedback";

async function main() {
  const [slug, days] = process.argv.slice(2);
  if (!slug) throw new Error("thiếu slug khoá");
  const course = await prisma.course.findUniqueOrThrow({ where: { slug }, select: { id: true } });
  const r = await palaceRetention(course.id, days ? Number(days) : undefined);
  const rate = (a: { reviewed: number; remembered: number }) => (a.reviewed ? `${((100 * a.remembered) / a.reviewed).toFixed(1)}%` : "chưa có");
  console.log(`người học có dữ liệu: ${r.learners}`);
  console.log(`có treo:    ${r.placed.remembered}/${r.placed.reviewed} nhớ (${rate(r.placed)})`);
  console.log(`không treo: ${r.held.remembered}/${r.held.reviewed} nhớ (${rate(r.held)})`);
}

main().finally(() => prisma.$disconnect());
