/**
 * Lưu trữ một khoá bằng cách đổi slug + chuyển sang archived (không xoá) để nhập lại bản mới cùng slug.
 *   tsx scripts/archive-rename-course.ts <slug> <slug-moi>
 */
import { prisma } from "@feedbackme/db";
async function main() {
  const [slug, next] = process.argv.slice(2);
  if (!slug || !next) throw new Error("usage: archive-rename-course.ts <slug> <slug-moi>");
  const c = await prisma.course.findUnique({ where: { slug }, select: { id: true, title: true, status: true, _count: { select: { enrollments: true } } } });
  if (!c) throw new Error(`không có khoá ${slug}`);
  console.log(`${c.title} · ${c.status} · ${c._count.enrollments} học viên`);
  await prisma.course.update({ where: { id: c.id }, data: { slug: next, status: "archived" } });
  console.log(`✔ đã lưu trữ: slug → ${next}`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
