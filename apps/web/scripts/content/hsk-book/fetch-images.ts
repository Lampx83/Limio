/**
 * Chép (chỉ đọc kho) các ảnh bài học có tên trong tệp danh sách vào một thư mục: dùng cho khoá có học liệu bị cổng bảo vệ
 * (ảnh trả 403 khi tải qua web). Chạy ở nơi có S3_* của web:
 *
 *   npx tsx scripts/content/hsk-book/fetch-images.ts <danh-sách.txt> <thư mục đích>
 *
 * Danh sách: mỗi dòng một tên tệp, như phần cuối của /api/lesson-media/images/<tên>.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lessonImageKeyFromFilename } from "../../../src/lib/storage-keys";
import { resolveKey } from "../../../src/lib/storage-serve";

async function main(listFile: string, outDir: string) {
  mkdirSync(outDir, { recursive: true });
  let got = 0;
  let bad = 0;
  for (const name of readFileSync(listFile, "utf8").split("\n").filter(Boolean)) {
    if (existsSync(`${outDir}/${name}`)) continue;
    const key = lessonImageKeyFromFilename(name);
    const file = key ? await resolveKey(key) : null;
    if (!file) {
      bad++;
      console.log("không thấy:", name);
      continue;
    }
    writeFileSync(`${outDir}/${name}`, await file.get());
    got++;
  }
  console.log(`đã chép ${got}, thiếu ${bad}`);
}

main(process.argv[2]!, process.argv[3]!).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
