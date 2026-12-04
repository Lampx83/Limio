/**
 * Đặt mục «Làm quen với nhà Rosie» (kèm chân dung) vào bài mở đầu khoá English Idioms đã nhập. Chạy trong container idiom-attach:
 *
 *   npx tsx scripts/content/english-idioms/them-nha-rosie.ts --dir <thư mục có mau.html, cu.html, <khoá>.jpg> [--dry-run]
 *
 * mau.html là thân bài mới (ảnh ghi `{{img:<khoá>}}`), cu.html là thân bài lúc dựng mẫu: nội dung trên máy chủ đã khác thì dừng,
 * không đè mất sửa đổi của người khác. Bản trước khi sửa được chép vào <thư mục>/ban-cu.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../src/lib/storage";
import { lessonImageKey } from "../../../src/lib/storage-keys";

const LESSON = "d64b85a8-f39b-467b-b869-b4a920b2f9b7";
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const dir = arg("dir"), dryRun = process.argv.includes("--dry-run");
  if (!dir) throw new Error("thiếu --dir");
  const template = readFileSync(join(dir, "mau.html"), "utf8"), before = readFileSync(join(dir, "cu.html"), "utf8");
  const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: LESSON }, select: { title: true, module: { select: { courseId: true } } } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
  const items = await prisma.contentItem.findMany({ where: { lessonId: LESSON, type: "richtext" } });
  const body = items.find((i) => (i.payload as { html: string }).html.includes('id="muc-khoa-hoc-nay-danh-cho-ai"'));
  if (!body) throw new Error("không thấy thân bài");
  const payload = body.payload as { html: string };
  if (payload.html.includes("data-nha-rosie")) return console.log("bài đã có mục nhân vật");
  if (payload.html.trim() !== before.trim()) throw new Error("thân bài đã khác lúc dựng mẫu, dựng lại mẫu rồi chạy");
  const keys = [...new Set([...template.matchAll(/\{\{img:([a-z]+)\}\}/g)].map((m) => m[1]!))];
  let html = template;
  for (const key of keys) {
    const file = readFileSync(join(dir, `${key}.jpg`));
    const now = new Date();
    const filename = `${owner.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}.jpg`;
    const target = lessonImageKey(now, filename);
    if (!dryRun) await storageFor(target).put(target.key, file, "image/jpeg");
    html = html.replaceAll(`{{img:${key}}}`, `/api/lesson-media/images/${filename}`);
  }
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""}: ${keys.length} chân dung — ${keys.join(", ")}`);
  if (dryRun) return console.log("chưa sửa gì");
  mkdirSync(join(dir, "ban-cu"), { recursive: true });
  writeFileSync(join(dir, "ban-cu", `${body.id}-${Date.now()}.json`), JSON.stringify(body, null, 1));
  await updateContentItem(owner.userId, body.id, { payload: { ...payload, html } });
  console.log("đã cập nhật");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
