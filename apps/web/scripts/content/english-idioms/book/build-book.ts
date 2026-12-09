/**
 * Dựng sách thành HTML (chạy từ apps/web, máy nào cũng được vì nhẹ):
 *
 *   npx tsx scripts/content/english-idioms/book/build-book.ts --assets <thư mục ảnh> --out <thư mục dựng> [--content en.json]
 *
 * Một Book (năm bài): --content source/book1.json; thư mục ảnh cần <bài>-<thành ngữ>.webp, art-*.webp và chân dung.
 *
 * Cả đường dựng:
 *   0. art.py <thư mục tranh> (server, qua hàng đợi Vidgen) rồi art_prep.py <thư mục tranh> <thư mục ảnh> <tranh khoá>.
 *      Tranh riêng chưa có thì tranh đầu trang lấy tranh mực của khoá, trang đầu và trang chuyện dàn kiểu khác.
 *   1. build-book.ts (tệp này)                      → book.html, quiz.json, read.json (bản đọc chữ lớn)
 *   2. render.py <thư mục dựng>   (server có Playwright, image vidgen-render trên 232) → pages/, book.json; thêm --pdf để in book.pdf (chỉ khi được yêu cầu)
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
import { readBook, readVolume } from "./content";
import { artQr, type QrStyle } from "./qr-art";
import { lessonSongId } from "./songs";
import { readerData, readingPages, renderBook } from "./layout";
import { renderVolume, volumeData, volumeReadingPages } from "./volume";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? process.argv[i + 1] : fallback;
  if (!value) throw new Error(`thiếu --${name}`);
  return value;
}

const content = arg("content", join(__dirname, "source/en.json"));
const out = arg("out");
const source = JSON.parse(readFileSync(content, "utf8"));
// mã QR vẽ kiểu sách (qr-art.ts): thầy 08/12/2026 chê mã vuông «ko nghệ thuật», 09/12 chọn kiểu số 3 «Rosie ở giữa» (seal).
// --qr-style plain|dots|rounded|seal để thử kiểu khác; check.py giải mã thử mọi mã trong bản in trước khi đưa nhà in.
const qrStyle = process.argv.includes("--qr-style") ? (arg("qr-style") as QrStyle) : "seal";
const qrUrl = (code: string) => (code.startsWith("http") ? code : `https://limio.vn/q/${code}`);
const qr = (code: string) =>
  qrStyle === "plain"
    ? renderToStaticMarkup(createElement(QRCodeSVG, { value: qrUrl(code), level: "M", marginSize: 2, fgColor: "#14332F", size: 100 }))
    : artQr(qrUrl(code), qrStyle);

mkdirSync(out, { recursive: true });
cpSync(arg("assets"), join(out, "assets"), { recursive: true });
cpSync(join(__dirname, "book.css"), join(out, "book.css"));
cpSync(join(__dirname, "render.py"), join(out, "render.py"));
// bài nào có đủ ảnh chờ của sáu phim và video mở bài (phim-bai<mã><a–f>.jpg, phim-intro<mã>.jpg) thì in khung phim
const hasFilm = (code: number) => ["a", "b", "c", "d", "e", "f"].map((x) => `bai${code}${x}`).concat(`intro${code}`).every((f) => existsSync(join(out, "assets", `phim-${f}.jpg`)));
// bài nào có đủ sáu tệp tiếng đọc hear-<mã><a–f>.mp4 trong thư mục ảnh thì trang thành ngữ có nút nghe
const hasAudio = (code: number) => ["a", "b", "c", "d", "e", "f"].every((x) => existsSync(join(out, "assets", `hear-${code}${x}.mp4`)));
// Book nào có ảnh chờ của bài hát (phim-song<số Book>.jpg; auto_book.py chép cùng video) thì có trang «Sing along»
// …và Lesson nào có ảnh chờ bài hát riêng (phim-song<Book>-l<Lesson>.jpg) thì trang «Sing along» nằm cuối Lesson đó
const hasSong = (volume: number, lesson?: number) => existsSync(join(out, "assets", `phim-${lesson ? lessonSongId(volume, lesson) : `song${volume}`}.jpg`));
const has = (art: string) => existsSync(join(out, "assets", `art-${art}.webp`));
// tệp có khoá "volume" là một Book của khoá (năm bài); không có là sách mẫu một bài
const built = source.volume
  ? ((v) => [renderVolume(v, qr, has), volumeReadingPages(v, qr, has), volumeData(v)] as const)(readVolume(source, hasFilm, hasAudio, hasSong))
  : ((b) => [renderBook(b, qr, has), readingPages(b, qr, has), readerData(b)] as const)(readBook(source));
writeFileSync(join(out, "book.html"), built[0]);
writeFileSync(join(out, "read.json"), JSON.stringify(built[1]));
writeFileSync(join(out, "quiz.json"), JSON.stringify(built[2]));
console.log(`đã dựng ${join(out, "book.html")}`);
