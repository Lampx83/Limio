/**
 * Đưa video dọc lên /shorts. Chạy ở nơi có biến DATABASE_URL, S3_* của web:
 *
 *   npx tsx scripts/upload-shorts.ts <thư mục có index.json, *.mp4, *.jpg> [--them]
 *
 * index.json là danh sách theo thứ tự lướt: [{ id, title, meaning, video, poster, card?, channel? }]. Không có --them thì nó thay
 * cả danh sách đang có; có --them thì chỉ thêm vào (thành ngữ đã có video được thay bằng bộ mới). Danh sách đưa lên sau cùng
 * nên người đang xem không gặp video thiếu. Không xoá tệp nào. Video đổi nội dung thì đổi tên tệp (trình duyệt lưu đệm một tuần).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mergeShorts, parseShorts, SHORTS_LIST_KEY, shortFileKey, shortFileType } from "../src/lib/shorts";
import { storageFor } from "../src/lib/storage";

async function main(dir: string, add: boolean) {
  const raw = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as unknown[];
  const list = parseShorts(raw);
  if (!list.length || list.length !== raw.length) throw new Error(`index.json có ${raw.length - list.length} mục hỏng (hoặc rỗng), chưa đưa lên gì`);
  const store = storageFor(SHORTS_LIST_KEY);
  let next = list;
  if (add) {
    // không đọc được danh sách đang có thì dừng, kẻo ghi đè mất
    if (!(await store.exists(SHORTS_LIST_KEY.key))) throw new Error("chưa thấy danh sách đang có, không dùng được --them");
    next = mergeShorts(parseShorts(JSON.parse((await store.get(SHORTS_LIST_KEY.key)).toString("utf8"))), list);
  }
  let bytes = 0;
  for (const name of list.flatMap((s) => [s.video, s.poster])) {
    const body = readFileSync(join(dir, name));
    const key = shortFileKey(name);
    await storageFor(key).put(key.key, body, shortFileType(name)!);
    bytes += body.length;
  }
  await store.put(SHORTS_LIST_KEY.key, Buffer.from(JSON.stringify(next, null, 1)), "application/json");
  console.log(`đã đưa lên ${list.length} video, ${(bytes / 1e6).toFixed(1)} MB; trang /shorts có ${next.length} video`);
}

main(process.argv[2]!, process.argv.includes("--them")).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
