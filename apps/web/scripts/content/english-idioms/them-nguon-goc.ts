/**
 * Thêm hộp «Nguồn gốc» (dữ liệu ở nguon-goc.json, mỗi chuyện kèm nguồn đã đọc) vào một bài English Idioms đã nhập.
 * Chạy trong container idiom-attach:
 *
 *   npx tsx scripts/content/english-idioms/them-nguon-goc.ts --lesson "Bài 1 ·" --backup <thư mục> [--dry-run]
 *
 * Chạy lại được: hộp cũ được thay, không nhân đôi. Nội dung trước khi sửa được chép ra <backup>.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { insertOrigins, type Origin } from "./chen-nguon-goc";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const prefix = arg("lesson"), backupDir = arg("backup"), dryRun = process.argv.includes("--dry-run");
  if (!prefix || !backupDir) throw new Error("thiếu tham số, xem đầu tệp");
  const origins = JSON.parse(readFileSync(join(__dirname, "nguon-goc.json"), "utf8")) as Record<string, Origin>;
  const lesson = await prisma.lesson.findFirstOrThrow({ where: { title: { startsWith: prefix }, module: { course: { slug: "english-idioms" } } }, select: { id: true, title: true, module: { select: { courseId: true } } } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
  const texts = await prisma.contentItem.findMany({ where: { lessonId: lesson.id, type: "richtext" } });
  const body = texts.find((t) => (t.payload as { html: string }).html.includes('id="muc-bon-thanh-ngu"'));
  if (!body) throw new Error("không thấy khối nội dung");
  const payload = body.payload as { html: string };
  const result = insertOrigins(payload.html, origins);
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""}: ${result.added.length} hộp — ${result.added.join(", ")}`);
  if (result.added.length === 0 || result.html === payload.html) return console.log("không có gì đổi");
  mkdirSync(backupDir, { recursive: true });
  writeFileSync(join(backupDir, `${lesson.id}-${Date.now()}.json`), JSON.stringify(body, null, 1));
  if (!dryRun) await updateContentItem(owner.userId, body.id, { payload: { ...payload, html: result.html } });
  console.log(dryRun ? "chưa sửa gì" : "đã cập nhật");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
