/**
 * Đưa tranh hộp «Did you know?» / «Behind the words» lên kho ảnh bài học, ghi địa chỉ ra --out (chạy trong container idiom-attach trên 224):
 *
 *   npx tsx scripts/content/english-idioms/nguon/tai-tranh.ts --dir <thư mục có <slug>.webp> --map map.json --out tranh-url.json
 *
 * map.json: {slug: tên thành ngữ (chữ thường)}. Tranh đã có trong --out thì không tải lại (chạy lại an toàn); muốn thay tranh thì xoá mục đó khỏi --out.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey } from "../../../../src/lib/storage-keys";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const dir = arg("dir"), mapFile = arg("map"), outFile = arg("out");
  if (!dir || !mapFile || !outFile) throw new Error("thiếu --dir, --map hoặc --out, xem đầu tệp");
  const map = JSON.parse(readFileSync(mapFile, "utf8")) as Record<string, string>;
  const urls = (existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {}) as Record<string, string>;
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;
  let up = 0, skipped = 0, missing = 0;
  for (const [slug, name] of Object.entries(map)) {
    if (urls[name]) { skipped++; continue; }
    const file = join(dir, `${slug}.webp`);
    if (!existsSync(file)) { missing++; continue; }
    const at = new Date();
    const filename = `${owner}-${at.getTime()}-${randomBytes(8).toString("hex")}.webp`;
    const key = lessonImageKey(at, filename);
    await storageFor(key).put(key.key, readFileSync(file), "image/webp");
    urls[name] = `/api/lesson-media/images/${filename}`;
    up++;
    if (up % 50 === 0) writeFileSync(outFile, JSON.stringify(urls, null, 1));
  }
  writeFileSync(outFile, JSON.stringify(urls, null, 1));
  console.log(`đã tải lên ${up}, đã có từ trước ${skipped}, chưa có tranh ${missing}; tổng ${Object.keys(urls).length}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e instanceof Error ? e.message : e); await prisma.$disconnect(); process.exit(1); });
