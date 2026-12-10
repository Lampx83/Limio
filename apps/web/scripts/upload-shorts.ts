/**
 * Đưa video dọc lên /shorts. Chạy ở nơi có biến DATABASE_URL, S3_* của web:
 *
 *   npx tsx scripts/upload-shorts.ts <thư mục có index.json, *.mp4, *.jpg>
 *
 * index.json là toàn bộ danh sách theo thứ tự lướt: [{ id, title, meaning, video, poster, card? }]. Danh sách đưa lên sau cùng
 * nên người đang xem không gặp video thiếu. Ghi đè danh sách cũ, không xoá tệp nào. Video đổi nội dung thì đổi tên tệp
 * (trình duyệt lưu đệm một tuần).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseShorts, SHORTS_LIST_KEY, shortFileKey, shortFileType } from "../src/lib/shorts";
import { storageFor } from "../src/lib/storage";

async function main(dir: string) {
  const raw = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as unknown[];
  const list = parseShorts(raw);
  if (!list.length || list.length !== raw.length) throw new Error(`index.json có ${raw.length - list.length} mục hỏng (hoặc rỗng), chưa đưa lên gì`);
  let bytes = 0;
  for (const name of list.flatMap((s) => [s.video, s.poster])) {
    const body = readFileSync(join(dir, name));
    const key = shortFileKey(name);
    await storageFor(key).put(key.key, body, shortFileType(name)!);
    bytes += body.length;
  }
  await storageFor(SHORTS_LIST_KEY).put(SHORTS_LIST_KEY.key, Buffer.from(JSON.stringify(list, null, 1)), "application/json");
  console.log(`đã đưa lên ${list.length} video, ${(bytes / 1e6).toFixed(1)} MB → /shorts`);
}

main(process.argv[2]!).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
