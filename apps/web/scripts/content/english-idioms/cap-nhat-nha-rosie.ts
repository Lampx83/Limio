/**
 * Đưa khối «Làm quen với nhà Rosie» ở bài mở đầu khoá English Idioms lên 12 nhân vật (xem cast12.ts). Chạy trong container idiom-attach:
 *
 *   npx tsx scripts/content/english-idioms/cap-nhat-nha-rosie.ts --dir <thư mục có oscar.jpg alfie.jpg june.jpg joe.jpg marmalade.jpg> [--dry-run]
 *
 * Ảnh người đã có giữ nguyên; ảnh người mới được tải lên kho tệp. Bản trước khi sửa chép vào <thư mục>/ban-cu. Chạy lại được.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../src/lib/storage";
import { lessonImageKey } from "../../../src/lib/storage-keys";
import { CAST, rewriteCast, type CastKey } from "./cast12";

const LESSON = "d64b85a8-f39b-467b-b869-b4a920b2f9b7";
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const dir = arg("dir"), dryRun = process.argv.includes("--dry-run");
  if (!dir) throw new Error("thiếu --dir");
  const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: LESSON }, select: { title: true, module: { select: { courseId: true } } } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
  const items = await prisma.contentItem.findMany({ where: { lessonId: LESSON, type: "richtext" } });
  const body = items.find((i) => (i.payload as { html: string }).html.includes("data-nha-rosie"));
  if (!body) throw new Error("không thấy khối nhân vật trong bài mở đầu");
  const payload = body.payload as { html: string };
  const uploaded = new Map<CastKey, string>(), puts: Promise<unknown>[] = [];
  const html = rewriteCast(payload.html, (key) => {
    const file = readFileSync(join(dir, `${key}.jpg`));
    const now = new Date();
    const filename = `${owner.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}.jpg`;
    uploaded.set(key, filename);
    if (!dryRun) {
      const target = lessonImageKey(now, filename);
      puts.push(storageFor(target).put(target.key, file, "image/jpeg"));
    }
    return `/api/lesson-media/images/${filename}`;
  });
  await Promise.all(puts);
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""}: ${CAST.length} nhân vật, ảnh mới: ${[...uploaded.keys()].join(", ") || "không"}`);
  if (html === payload.html) return console.log("bài đã đủ 12 nhân vật");
  if (dryRun) return console.log("chưa sửa gì");
  mkdirSync(join(dir, "ban-cu"), { recursive: true });
  writeFileSync(join(dir, "ban-cu", `${body.id}-${Date.now()}.json`), JSON.stringify(body, null, 1));
  await updateContentItem(owner.userId, body.id, { payload: { ...payload, html } });
  console.log("đã cập nhật");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
