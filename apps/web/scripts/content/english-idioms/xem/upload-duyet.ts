/**
 * Đưa trang «Duyệt nhanh» lên /read/english-idioms-xem, KHÔNG đụng index.html của trang xem đầy đủ
 * (upload-book.ts luôn ghi index.html nên không dùng được ở đây). Ghi đè tệp cùng tên, không xoá gì.
 * Chạy trong ảnh worker có biến DATABASE_URL, S3_* của web: xem up-duyet.sh.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { bookFileKey, bookFileType } from "../src/lib/books";
import { storageFor } from "../src/lib/storage";

const SLUG = "english-idioms-xem";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

async function main(dir: string) {
  const files = walk(dir)
    .map((full) => ({ full, rel: relative(dir, full) }))
    .filter((f) => (f.rel === "duyet.html" || f.rel.startsWith("duyet/") || f.rel.startsWith("duyetm/")) && bookFileType(f.rel))
    // dữ liệu và trang đưa lên sau ảnh, phim để người đang xem không thấy đường dẫn chưa có tệp
    .sort((a, b) => Number(!a.rel.startsWith("duyetm/")) - Number(!b.rel.startsWith("duyetm/")));
  let bytes = 0;
  for (const { full, rel } of files) {
    const body = readFileSync(full);
    const key = bookFileKey(SLUG, rel);
    await storageFor(key).put(key.key, body, bookFileType(rel)!);
    bytes += body.length;
  }
  console.log(`đã đưa lên ${files.length} tệp, ${(bytes / 1e6).toFixed(1)} MB → /read/${SLUG}/duyet.html`);
}

main(process.argv[2]!).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
