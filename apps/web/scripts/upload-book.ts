/**
 * Đưa sách lật (thư mục ráp bởi content/english-idioms/book/assemble.py) lên kho lưu trữ để đọc ở /read/<sách>.
 * Chạy ở nơi có biến DATABASE_URL, S3_* của web:
 *
 *   npx tsx scripts/upload-book.ts <sách> <thư mục sách lật>
 *
 * Ghi đè bản đang đọc, không xoá gì. Trang index.html của bản đăng là xem.html (bản đủ doctype), đưa lên sau cùng.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { bookFileKey, bookFileType, findBook } from "../src/lib/books";
import { storageFor } from "../src/lib/storage";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

async function main(slug: string, dir: string) {
  if (!findBook(slug)) throw new Error(`không có sách ${slug}`);
  const files = walk(dir)
    .map((full) => ({ full, rel: relative(dir, full) }))
    .filter((f) => f.rel !== "index.html" && f.rel !== "xem.html" && bookFileType(f.rel));
  files.push({ full: join(dir, "xem.html"), rel: "index.html" });
  let bytes = 0;
  for (const { full, rel } of files) {
    const body = readFileSync(full);
    const key = bookFileKey(slug, rel);
    await storageFor(key).put(key.key, body, bookFileType(rel)!);
    bytes += body.length;
  }
  console.log(`đã đưa lên ${files.length} tệp, ${(bytes / 1e6).toFixed(1)} MB → /read/${slug}`);
}

main(process.argv[2]!, process.argv[3]!).then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
