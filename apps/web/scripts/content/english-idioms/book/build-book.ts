/**
 * Dựng sách mẫu thành HTML (chạy từ apps/web, máy nào cũng được vì nhẹ):
 *
 *   npx tsx scripts/content/english-idioms/book/build-book.ts --assets <thư mục ảnh> --out <thư mục dựng> [--content en.json]
 *
 * Cả đường dựng:
 *   1. build-book.ts (tệp này)                      → book.html, quiz.json
 *   2. render.py <thư mục dựng>   (server có Playwright, image vidgen-render trên 232) → book.pdf, pages/, book.json
 *   3. check.py <thư mục dựng>    (cần opencv, pypdf) → giải mã thử mọi mã QR, ghi book-print.pdf có TrimBox/BleedBox
 *   4. assemble.py <thư mục dựng> <thư mục phim> <thư mục mới> → sách lật tĩnh (index.html + pages, videos…)
 *   5. try_reader.py <sách lật> <thư mục ảnh chụp>  (server có Playwright) → bấm thử trên máy tính và điện thoại
 *
 * Thư mục ảnh: 1…4.webp (tranh mực), <tên>.jpg (chân dung), bai001?-{lit,mean}-NNNN.jpg (khung phim không chữ).
 * Ảnh và phim của bản mẫu giữ trên server 224: services/idiom-media/english-idioms/media/sach/.
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readBook } from "./content";
import { renderBook } from "./layout";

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
  renderToStaticMarkup(createElement(QRCodeSVG, { value: `https://limio.vn/q/${code}`, level: "M", marginSize: 2, fgColor: "#14332F", size: 100 }));

mkdirSync(out, { recursive: true });
cpSync(arg("assets"), join(out, "assets"), { recursive: true });
cpSync(join(__dirname, "book.css"), join(out, "book.css"));
cpSync(join(__dirname, "render.py"), join(out, "render.py"));
writeFileSync(join(out, "book.html"), renderBook(book, qr));
writeFileSync(
  join(out, "quiz.json"),
  JSON.stringify({ idioms: book.lesson.idioms.map((i) => ({ name: i.name, meaning: i.definition })), guess: book.lesson.guess.choices, quiz: book.quiz }),
);
console.log(`đã dựng ${join(out, "book.html")}`);
