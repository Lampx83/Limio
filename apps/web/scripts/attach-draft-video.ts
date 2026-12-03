/**
 * Gắn video nháp lên đầu một bài, ẨN (isHidden=true) để học viên chưa thấy cho đến khi duyệt.
 *   tsx scripts/attach-draft-video.ts <file.mp4> <lessonId> [--dry-run]
 */
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { getPrimaryS3Storage } from "../src/lib/storage";
import { lessonVideoKey } from "../src/lib/storage-keys";

async function main() {
  const [file, lessonId] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  if (!file || !lessonId) throw new Error("usage: attach-draft-video.ts <file.mp4> <lessonId> [--dry-run]");
  const ms = Date.now();
  const filename = `${randomUUID()}-${ms}-${randomBytes(8).toString("hex")}.mp4`;
  const key = lessonVideoKey(new Date(ms), filename);
  const body = readFileSync(file);
  const id = randomUUID();
  const url = `/api/lesson-media/videos/${filename}`;
  console.log("key:", key.key, "bytes:", body.length, "url:", url);
  const before = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`select count(*)::bigint n from "ContentItem" where "lessonId" = $1`, lessonId);
  console.log("khối hiện có trong bài:", String(before[0]!.n));
  if (dry) { console.log("[dry-run] không ghi"); await prisma.$disconnect(); return; }
  await getPrimaryS3Storage("public")!.put(key.key, body, "video/mp4");
  console.log("đã tải tệp lên kho");
  await prisma.$executeRawUnsafe(`update "ContentItem" set "orderIndex" = "orderIndex" + 1000 where "lessonId" = $1`, lessonId);
  await prisma.$executeRawUnsafe(`update "ContentItem" set "orderIndex" = "orderIndex" - 999 where "lessonId" = $1`, lessonId);
  await prisma.$executeRawUnsafe(
    `insert into "ContentItem" (id, "lessonId", type, payload, "orderIndex", "createdAt", "isHidden") values ($1, $2, 'video'::"ContentType", $3::jsonb, 0, now(), true)`,
    id, lessonId, JSON.stringify({ url }),
  );
  console.log("đã thêm khối video nháp, id:", id);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e?.message ?? e); process.exit(1); });
