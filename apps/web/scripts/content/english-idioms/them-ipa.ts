/**
 * Thêm dòng phát âm IPA dưới tên từng thành ngữ trong các bài English Idioms đã nhập (thầy 08/12/2026).
 *
 *   npx tsx scripts/content/english-idioms/them-ipa.ts --course english-idioms --module "Book 1:" --data ipa-book1.json --backup <thư mục> [--dry-run]
 *   npx tsx scripts/content/english-idioms/them-ipa.ts --source book/source/book1.json --data ipa-book1.json   # tệp nguồn sách
 *
 * `--module`: chỉ sửa bài trong chặng có tên bắt đầu bằng chữ này. Bắt buộc: bảng IPA chỉ phủ một Book, quét cả khoá thì
 * bài ở Book khác (trùng vài thành ngữ) sẽ có IPA lác đác một hai cụm, trông như lỗi.
 * Chạy lại được: dòng cũ được thay. Nội dung trước khi sửa được chép ra <backup>. Bài nào không có thành ngữ trong bảng thì để nguyên.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { insertIpa } from "./chen-ipa";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const ipa = JSON.parse(readFileSync(join(__dirname, arg("data") ?? "ipa-book1.json"), "utf8")) as Record<string, string>;

function source(file: string) {
  const data = JSON.parse(readFileSync(file, "utf8")) as { lessons: { title: string; items: { payload?: { html?: string } }[] }[] };
  for (const lesson of data.lessons) for (const item of lesson.items) {
    const html = item.payload?.html;
    if (!html?.includes('id="muc-')) continue;
    const r = insertIpa(html, ipa);
    if (r.added.length) { item.payload!.html = r.html; console.log(lesson.title, r.added.length, r.missing.length ? `thiếu: ${r.missing.join(", ")}` : ""); }
  }
  writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
}

async function database() {
  const { prisma } = await import("@feedbackme/db");
  const { updateContentItem } = await import("@feedbackme/core-lms");
  const backupDir = arg("backup"), dryRun = process.argv.includes("--dry-run");
  if (!backupDir) throw new Error("thiếu --backup");
  const moduleTitle = arg("module");
  if (!moduleTitle) throw new Error('thiếu --module (vd. "Book 1:")');
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: arg("course") ?? "english-idioms" }, select: { id: true } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  const items = await prisma.contentItem.findMany({ where: { type: "richtext", lesson: { module: { courseId: course.id, title: { startsWith: moduleTitle } } } }, select: { id: true, payload: true, lesson: { select: { title: true } } } });
  mkdirSync(backupDir, { recursive: true });
  let changed = 0;
  for (const item of items) {
    const payload = item.payload as { html?: string };
    if (!payload.html?.includes('id="muc-')) continue;
    const r = insertIpa(payload.html, ipa);
    if (!r.added.length || r.html === payload.html) continue;
    console.log(`${item.lesson?.title}: ${r.added.length} IPA${r.missing.length ? ` (thiếu: ${r.missing.join(", ")})` : ""}`);
    writeFileSync(join(backupDir, `${item.id}-${Date.now()}.json`), JSON.stringify(item, null, 1));
    if (!dryRun) await updateContentItem(owner.userId, item.id, { payload: { ...payload, html: r.html } });
    changed++;
  }
  console.log(dryRun ? `dry-run: ${changed} khối sẽ đổi` : `đã cập nhật ${changed} khối`);
  await prisma.$disconnect();
}

const file = arg("source");
if (file) source(file);
else database().catch((e) => { console.error(e); process.exit(1); });
