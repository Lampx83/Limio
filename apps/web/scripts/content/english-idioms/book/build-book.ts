/**
 * Dựng sách thành HTML (chạy từ apps/web, máy nào cũng được vì nhẹ):
 *
 *   npx tsx scripts/content/english-idioms/book/build-book.ts --assets <thư mục ảnh> --out <thư mục dựng> [--content en.json]
 *
 * Cả đường dựng:
 *   0. art.py <thư mục tranh> (server, qua hàng đợi Vidgen) rồi art_prep.py <thư mục tranh> <thư mục ảnh> <tranh khoá>.
 *      Tranh riêng chưa có thì tranh đầu trang lấy tranh mực của khoá, trang đầu và trang chuyện dàn kiểu khác.
 *   1. build-book.ts (tệp này)                      → book.html, quiz.json, read.json (bản đọc chữ lớn)
 *   2. render.py <thư mục dựng>   (server có Playwright, image vidgen-render trên 232) → book.pdf, pages/, book.json
 *   3. check.py <thư mục dựng>    (cần opencv, pypdf) → giải mã thử mọi mã QR, ghi book-print.pdf có TrimBox/BleedBox
 *   4. assemble.py <thư mục dựng> <thư mục phim> <thư mục mới> → sách lật tĩnh (index.html + pages, videos…)
 *   5. try_reader.py <sách lật> <thư mục ảnh chụp>  (server có Playwright) → bấm thử trên máy tính và điện thoại
 *
 * Thư mục ảnh: 1…6.webp (tranh mực của sáu thành ngữ), art-*.webp (art_prep.py), ink-1…6.webp (art_prep.py --ink),
 * <tên>.jpg (chân dung), phim-bai501a…f.jpg và phim-intro501.jpg (ảnh chờ 16:9: khung cảnh quay gốc không chữ).
 * Ảnh và phim của bản mẫu giữ trên server 224: services/idiom-media/english-idioms/media/sach/.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readBook } from "./content";
import { readerData, readingPages, renderBook } from "./layout";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? process.argv[i + 1] : fallback;
  if (!value) throw new Error(`thiếu --${name}`);
  return value;
}

const content = arg("content", join(__dirname, "source/en.json"));
const out = arg("out");
const book = readBook(JSON.parse(readFileSync(content, "utf8")));
const qr = (code: string) =>
  renderToStaticMarkup(createElement(QRCodeSVG, { value: code.startsWith("http") ? code : `https://limio.vn/q/${code}`, level: "M", marginSize: 2, fgColor: "#14332F", size: 100 }));

mkdirSync(out, { recursive: true });
cpSync(arg("assets"), join(out, "assets"), { recursive: true });
cpSync(join(__dirname, "book.css"), join(out, "book.css"));
cpSync(join(__dirname, "render.py"), join(out, "render.py"));
const has = (art: string) => existsSync(join(out, "assets", `art-${art}.webp`));
writeFileSync(join(out, "book.html"), renderBook(book, qr, has));
writeFileSync(join(out, "read.json"), JSON.stringify(readingPages(book, qr, has)));
writeFileSync(join(out, "quiz.json"), JSON.stringify(readerData(book)));
console.log(`đã dựng ${join(out, "book.html")}`);
