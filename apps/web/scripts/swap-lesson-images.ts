/**
 * Thay ảnh bài học đã gắn: mọi chỗ trong ContentItem.payload nhắc tới URL cũ được đổi sang URL mới, rồi xoá tệp cũ khỏi kho.
 *
 *   tsx --env-file=<env> scripts/swap-lesson-images.ts <map.json> <backup.json> [--dry-run] [--keep-old]
 *
 * map.json: { "/api/lesson-media/images/<cũ>.webp": "/api/lesson-media/images/<mới>.webp", ... }
 * (ảnh mới tải trước bằng `hsk-upload-images.ts`). Chỉ đụng chuỗi URL, không đổi cấu trúc khối.
 * Các hàng bị sửa được lưu trước vào <backup.json>. Tệp cũ chỉ bị xoá khi không còn hàng nào nhắc tới nó.
 * Không đọc cột `type` (enum vocab_list trên prod mới hơn client dev).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { storageFor } from "../src/lib/storage";
import { lessonImageKey } from "../src/lib/storage-keys";

const PREFIX = "/api/lesson-media/images/";

async function main() {
  const [mapFile, backupFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const dry = process.argv.includes("--dry-run");
  const keepOld = process.argv.includes("--keep-old");
  if (!mapFile || !backupFile) throw new Error("usage: swap-lesson-images.ts <map.json> <backup.json> [--dry-run]");
  const map: Record<string, string> = JSON.parse(readFileSync(mapFile, "utf8"));
  const pairs = Object.entries(map);
  // Cặp URL (cả hai bắt đầu bằng PREFIX) thì tệp cũ được dọn; cặp còn lại là thay chữ thuần (alt/chú thích), tối thiểu 20 ký tự.
  const isUrl = ([a, b]: [string, string]) => a.startsWith(PREFIX) && b.startsWith(PREFIX);
  for (const p of pairs) {
    if (p[0] === p[1] || (!isUrl(p) && (p[0].length < 20 || p[0].startsWith(PREFIX) || p[1].startsWith(PREFIX)))) throw new Error(`cặp không hợp lệ: ${p[0]} → ${p[1]}`);
  }

  const touched: { id: string; payload: unknown }[] = [];
  for (const [oldUrl, newUrl] of pairs) {
    const rows = await prisma.$queryRawUnsafe<{ id: string; payload: unknown }[]>(
      `select id, payload from "ContentItem" where payload::text like $1`,
      `%${oldUrl}%`,
    );
    console.log(`${oldUrl.slice(0, 90)}…: ${rows.length} khối`);
    for (const r of rows) {
      if (!touched.some((t) => t.id === r.id)) touched.push({ id: r.id, payload: structuredClone(r.payload) });
    }
    void newUrl;
  }
  if (dry) {
    console.log(`[dry-run] sẽ sửa ${touched.length} khối`);
    await prisma.$disconnect();
    return;
  }
  writeFileSync(backupFile, JSON.stringify(touched, null, 1));
  for (const t of touched) {
    let s = JSON.stringify(t.payload);
    for (const [a, b] of pairs) s = s.split(a).join(b);
    await prisma.$executeRawUnsafe(`update "ContentItem" set payload = $1::jsonb where id = $2`, s, t.id);
  }
  console.log(`đã sửa ${touched.length} khối (sao lưu ${backupFile})`);

  if (!keepOld) {
    for (const [oldUrl] of pairs.filter(isUrl)) {
      const left = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`select count(*)::bigint n from "ContentItem" where payload::text like $1`, `%${oldUrl}%`);
      if (Number(left[0]!.n) > 0) {
        console.log(`giữ ${oldUrl}: còn ${left[0]!.n} khối nhắc tới`);
        continue;
      }
      const filename = oldUrl.slice(PREFIX.length);
      const ms = Number(/-(\d{13})-[0-9a-f]+\.webp$/.exec(filename)?.[1]);
      if (!ms) {
        console.log(`không suy ra ngày tải của ${filename}, bỏ qua xoá`);
        continue;
      }
      const key = lessonImageKey(new Date(ms), filename);
      await storageFor(key).delete(key.key);
      console.log(`đã xoá tệp cũ ${filename}`);
    }
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
