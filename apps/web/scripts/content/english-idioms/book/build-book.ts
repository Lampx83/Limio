/**
 * Dựng sách mẫu thành HTML (chạy từ apps/web, máy nào cũng được vì nhẹ):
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
 * Thư mục ảnh: 1…4.webp (tranh mực), art-*.webp và ink-*.webp (art_prep.py), <tên>.jpg (chân dung),
 * phim-bai001?.jpg (ảnh chờ 16:9 của phim: khung cảnh quay gốc không chữ, đủ trên dưới).
 * Ảnh và phim của bản mẫu giữ trên server 224: services/idiom-media/english-idioms/media/sach/.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readBook } from "./content";
import { readingPages, renderBook } from "./layout";
import { smartText } from "./typeset";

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
writeFileSync(
  join(out, "quiz.json"),
  // chữ quiz của sách lật cùng một kiểu dấu câu với trang in; đáp án người học phải gõ thì giữ nguyên
  JSON.stringify(
    { idioms: book.lesson.idioms.map((i) => ({ name: i.name, meaning: i.definition })), guess: book.lesson.guess.choices, quiz: book.quiz },
    (key, value) => (typeof value === "string" && key !== "answer" ? smartText(value) : value),
  ),
);
console.log(`đã dựng ${join(out, "book.html")}`);
