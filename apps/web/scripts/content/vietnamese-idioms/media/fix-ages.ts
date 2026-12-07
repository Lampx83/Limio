/**
 * Sửa tuổi nhân vật trong các khối chữ của khoá đã đăng (thầy 07/12/2026: Bống 8→13, Chú Út 27→25), không nhập lại cả khoá.
 *   pnpm exec tsx scripts/content/vietnamese-idioms/media/fix-ages.ts [--course vietnamese-idioms] [--dry-run]
 * Idempotent: chạy lại thì không còn gì để đổi.
 */
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";

export const AGE_FIXES: Array<[RegExp, string]> = [
  [/(Bống<\/strong>\s*\()8( tuổi\))/g, "$113$2"],
  [/(Chú Út<\/strong>\s*\()27( tuổi\))/g, "$125$2"],
  [/Bống tám tuổi/g, "Bống mười ba tuổi"],
];
export const fixAges = (html: string) => AGE_FIXES.reduce((h, [re, to]) => h.replace(re, to), html);

async function main() {
  const i = process.argv.indexOf("--course");
  const slug = i >= 0 ? process.argv[i + 1]! : "vietnamese-idioms";
  const dry = process.argv.includes("--dry-run");
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug } }, orderBy: { createdAt: "asc" }, select: { userId: true } });
  if (!owner) throw new Error(`khoá ${slug} chưa có giảng viên`);
  const items = await prisma.contentItem.findMany({ where: { type: "richtext", lesson: { module: { course: { slug } } } }, select: { id: true, payload: true } });
  let changed = 0;
  for (const it of items) {
    const html = String((it.payload as { html?: string }).html ?? "");
    const out = fixAges(html);
    if (out === html) continue;
    changed++;
    console.log(`${dry ? "(dry-run) " : ""}sửa khối ${it.id}`);
    if (!dry) await updateContentItem(owner.userId, it.id, { payload: { html: out } }, prisma);
  }
  console.log(`${dry ? "(dry-run) " : ""}đã sửa ${changed}/${items.length} khối`);
  await prisma.$disconnect();
}
if (process.argv[1] && process.argv[1].endsWith("fix-ages.ts")) main().catch((e) => { console.error(e); process.exit(1); });
