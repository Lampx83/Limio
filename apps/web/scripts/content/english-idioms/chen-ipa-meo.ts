/**
 * Đưa phiên âm IPA và mẹo nhớ còn thiếu lên MỌI bài đang hiện của khoá English Idioms (thầy 10/12/2026).
 *   tsx chen-ipa-meo.ts <ipa.json> <meo.json> --backup <tệp> [--dry-run]
 *   tsx chen-ipa-meo.ts --restore <tệp>
 * Chỉ THÊM: khối đã có dòng IPA thì giữ nguyên dòng cũ; mục đã có hộp 💡 thì không thêm hộp nữa. Chạy lại được.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { insertIpa } from "./chen-ipa";
import { insertTips } from "./chen-meo";

type Backup = { id: string; payload: { html: string } }[];

async function main() {
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;
  const write = (id: string, payload: object) => updateContentItem(owner, id, { payload }, prisma);

  const restore = process.argv.indexOf("--restore");
  if (restore >= 0) {
    const old: Backup = JSON.parse(readFileSync(process.argv[restore + 1]!, "utf8"));
    for (const c of old) await write(c.id, c.payload);
    return console.log(`đã trả lại ${old.length} khối`);
  }

  const ipa: Record<string, string> = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
  const tips: Record<string, string> = JSON.parse(readFileSync(process.argv[3]!, "utf8"));
  const backupFile = process.argv[process.argv.indexOf("--backup") + 1]!;
  const dry = process.argv.includes("--dry-run");

  const items = await prisma.contentItem.findMany({
    where: { type: "richtext", isHidden: false, lesson: { isHidden: false, title: { startsWith: "Lesson " }, module: { courseId: course.id, isHidden: false } } },
    select: { id: true, payload: true },
  });
  const changes: { id: string; before: { html: string }; after: { html: string } }[] = [];
  let ipaAdded = 0;
  let tipAdded = 0;
  const noIpa: string[] = [];
  const noTip: string[] = [];
  for (const item of items) {
    const before = item.payload as { html: string };
    if (!before.html?.includes('id="muc-1-')) continue;
    let html = before.html;
    if (!html.includes('data-ipa="1"')) {
      const out = insertIpa(html, ipa);
      html = out.html;
      ipaAdded += out.added.length;
      noIpa.push(...out.missing);
    }
    const tip = insertTips(html, tips);
    html = tip.html;
    tipAdded += tip.added.length;
    noTip.push(...tip.missing);
    if (html !== before.html) changes.push({ id: item.id, before, after: { ...before, html } });
  }
  console.log(`${changes.length} khối cần sửa · thêm ${ipaAdded} dòng IPA, ${tipAdded} hộp mẹo nhớ`);
  console.log(`không có IPA: ${noIpa.length} ${noIpa.slice(0, 10).join(" | ")}`);
  console.log(`không có mẹo: ${noTip.length} ${noTip.slice(0, 10).join(" | ")}`);
  if (dry) return console.log("(dry-run) không ghi gì");
  if (existsSync(backupFile)) throw new Error(`${backupFile} đã có: đổi tên khác để không đè bản lưu`);
  writeFileSync(backupFile, JSON.stringify(changes.map((c) => ({ id: c.id, payload: c.before }))));
  for (const c of changes) await write(c.id, c.after);
  console.log(`xong ${changes.length} khối. Bản cũ lưu ở ${backupFile}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
