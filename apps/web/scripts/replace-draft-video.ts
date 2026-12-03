/**
 * Thay tệp video của một khối video đang ẩn (giữ nguyên isHidden và vị trí).
 *   tsx scripts/replace-draft-video.ts <file.mp4> <contentItemId>
 */
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { getPrimaryS3Storage } from "../src/lib/storage";
import { lessonVideoKey } from "../src/lib/storage-keys";

async function main() {
  const [file, itemId] = process.argv.slice(2);
  if (!file || !itemId) throw new Error("usage: replace-draft-video.ts <file.mp4> <contentItemId>");
  const check = await prisma.$queryRawUnsafe<{ h: boolean }[]>(`select "isHidden" as h from "ContentItem" where id = $1`, itemId);
  if (!check[0] || check[0].h !== true) throw new Error("khối không tồn tại hoặc không ở trạng thái ẩn");
  const ms = Date.now();
  const filename = `${randomUUID()}-${ms}-${randomBytes(8).toString("hex")}.mp4`;
  const key = lessonVideoKey(new Date(ms), filename);
  await getPrimaryS3Storage("public")!.put(key.key, readFileSync(file), "video/mp4");
  const url = `/api/lesson-media/videos/${filename}`;
  await prisma.$executeRawUnsafe(`update "ContentItem" set payload = jsonb_set(payload, '{url}', to_jsonb($1::text)) where id = $2`, url, itemId);
  console.log("đã thay video, url mới:", url);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e?.message ?? e); process.exit(1); });
