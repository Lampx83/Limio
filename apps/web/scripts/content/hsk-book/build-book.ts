/**
 * Dựng sách lật HSK (chạy từ apps/web, nhẹ nên máy nào cũng được):
 *
 *   npx tsx scripts/content/hsk-book/build-book.ts --source <chủ đề.json> --assets <thư mục ảnh> --out <thư mục dựng>
 *       [--level 1] [--volume 1] [--name "Xin chào, rất vui được biết bạn"] [--course hsk-1-goc]
 *
 * Cả đường dựng (xem README.md): export.sql → build-book.ts → render.py (server có Playwright) → assemble.py (dùng lại của
 * english-idioms/book) → upload-book.ts. Thư mục ảnh chứa tệp ảnh mà bài dùng (tên như trong /api/lesson-media/images/<tên>).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { esc, lessonUnits, type Chapter } from "./layout";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? process.argv[i + 1] : fallback;
  if (!value) throw new Error(`thiếu --${name}`);
  return value;
}

const here = __dirname;
const level = arg("level", "1");
const volume = arg("volume", "1");
const course = arg("course", `hsk-${level}-goc`);
const out = arg("out");
const assets = arg("assets");
const chapter = JSON.parse(readFileSync(arg("source"), "utf8")) as Chapter;
const [, topicZh = "", topicVi = ""] = /^Chủ đề \d+ · ([^—]+)—\s*(.*)$/.exec(chapter.module) ?? [];
const name = arg("name", topicVi.trim() || chapter.module);
const courseUrl = `https://limio.vn/learn/${course}`;

const sections = chapter.lessons.map((lesson, i) => ({ ...lessonUnits(lesson, i, courseUrl), description: lesson.description ?? "" }));
const used = [...new Set(sections.flatMap((s) => s.units.flatMap((u) => [...u.matchAll(/src="assets\/([^"]+)"/g)].map((m) => m[1]!))))];
// ảnh bìa: ảnh cảnh của bài khoá đầu tiên
const coverImage = used[1] ?? used[0];

mkdirSync(join(out, "assets"), { recursive: true });
const missing: string[] = [];
for (const file of used) {
  const from = join(assets, file);
  if (existsSync(from)) copyFileSync(from, join(out, "assets", file));
  else missing.push(file);
}
if (missing.length) throw new Error(`thiếu ${missing.length} ảnh trong ${assets}: ${missing.join(", ")}`);
for (const f of ["book.css", "paginate.js", "render.py", "fonts.json"]) copyFileSync(join(here, f), join(out, f));

const toc = sections
  .map((s) => `<li><span class="t"><b>${esc(s.zh)}</b> ${esc(s.vi)}</span><i></i><span class="p" data-toc="${s.id}"></span></li>`)
  .join("");
const flow = sections
  .map((s) => `<section class="lesson" id="${s.id}" data-vi="${esc(s.vi)}" data-zh="${esc(s.zh)}" data-desc="${esc(s.description)}">${s.units.join("")}</section>`)
  .join("\n");

const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>HSK ${level} · Quyển ${volume}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;700&family=Noto+Sans+SC:wght@400;500;700&family=Noto+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap">
<link rel="stylesheet" href="book.css"></head>
<body data-level="${level}" data-volume="${volume}" data-topic="${esc(name)}">
<div id="pages">
  <div class="page cover" data-page="1" data-fixed="1">
    <div class="cover-in">
      <p class="lv">汉语 · 第${volume}册</p>
      <h1>HSK ${level}</h1>
      <p class="sub">Quyển ${volume}: ${esc(name)}</p>
      ${coverImage ? `<img class="cover-img" src="assets/${coverImage}" alt="">` : ""}
      <p class="pub">Limio · limio.vn</p>
    </div>
  </div>
  <div class="page title" data-page="2" data-fixed="1">
    <div class="frame"></div><div class="body center">
      <p class="lv">${esc(topicZh.trim())}</p>
      <h1>Tiếng Trung chuẩn HSK 3.0 · Cấp ${level}</h1>
      <p class="sub">Mai ở Thành Đô</p>
      <p class="what">Quyển ${volume}: ${esc(name)}</p>
      <p class="who">Limio</p>
    </div>
  </div>
  <div class="page toc" data-page="3" data-fixed="1">
    <div class="frame"></div><div class="folio">3</div><div class="body"><h2>Mục lục</h2><ol class="contents">${toc}</ol>
      <p class="fine">Bài tập có chấm điểm, nghe hội thoại và xem phim nằm trên web: ${esc(courseUrl.replace(/^https?:\/\//, ""))}.</p></div>
  </div>
</div>
<div id="flow">
${flow}
</div>
<script src="paginate.js"></script>
</body></html>
`;
writeFileSync(join(out, "book.html"), html);
// reader (assemble.py) đọc quiz.json: sách HSK không có quiz trên trang, bài tập ở web
writeFileSync(join(out, "quiz.json"), JSON.stringify({ films: {}, review: 0, idioms: [] }));
// giao diện máy đọc (dùng chung với sách Idioms) đổi sang tiếng Việt; khoá lưu trạng thái đọc riêng từng quyển, vì mọi sách
// ở cùng một địa chỉ limio.vn và dùng chung localStorage
const ui = JSON.parse(readFileSync(join(here, "ui.json"), "utf8"));
const prefix = `hsk${level}-q${volume}-`;
ui.replace = { ...ui.replace, "<h1>English Idioms</h1>": `<h1>HSK ${level} · Quyển ${volume}</h1>`, "idioms-": prefix };
writeFileSync(join(out, "ui.json"), JSON.stringify(ui, null, 2));
console.log(`đã dựng ${join(out, "book.html")}: ${sections.length} bài, ${used.length} ảnh`);
