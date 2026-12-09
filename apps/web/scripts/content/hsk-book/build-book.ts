/**
 * Dựng sách lật HSK (chạy từ apps/web, nhẹ nên máy nào cũng được):
 *
 *   npx tsx scripts/content/hsk-book/build-book.ts --source <chủ đề.json> --assets <thư mục ảnh> --audio <thư mục tiếng đọc> --out <thư mục dựng>
 *       [--films <thư mục phim>] [--level 1] [--volume 1] [--name "Xin chào, rất vui được biết bạn"] [--course hsk-1-goc]
 *
 * Cả đường dựng (xem README.md): export.sql → build-book.ts → render.py (server có Playwright) → assemble.py (dùng lại của
 * english-idioms/book) → upload-book.ts. Thư mục ảnh chứa tệp ảnh mà bài dùng (tên như trong /api/lesson-media/images/<tên>).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artQr } from "../english-idioms/book/qr-art";
import { esc, lessonUnits, qrBlock, type Chapter } from "./layout";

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
const audio = arg("audio");
// phim của bài (tuỳ chọn): <thư mục>/<mã>.mp4 + <mã>.jpg (ảnh chờ), mã = hsk<cấp>q<quyển>l<số bài>; không có thì bài chỉ ghi "phim xem trên web"
const filmsDir = process.argv.includes("--films") ? arg("films") : null;
const chapter = JSON.parse(readFileSync(arg("source"), "utf8")) as Chapter;
const [, topicZh = "", topicVi = ""] = /^Chủ đề \d+ · ([^—]+)—\s*(.*)$/.exec(chapter.module) ?? [];
const name = arg("name", topicVi.trim() || chapter.module);
const courseUrl = `https://limio.vn/learn/${course}`;

const qr = (code: string) => artQr(`https://limio.vn/q/${code}`, "dots");
const filmId = (i: number) => `hsk${level}q${volume}l${i}`;
const films: Record<number, string> = {};
chapter.lessons.forEach((lesson, i) => {
  if (filmsDir && lesson.items.some((it) => it.type === "video") && existsSync(join(filmsDir, `${filmId(i)}.mp4`)) && existsSync(join(filmsDir, `${filmId(i)}.jpg`))) films[i] = filmId(i);
});
const sections = chapter.lessons.map((lesson, i) => ({ ...lessonUnits(lesson, i, courseUrl, { qr, level: Number(level), volume: Number(volume), films }), description: lesson.description ?? "" }));
// ảnh chờ của phim (phim-<mã>.jpg) đến từ thư mục phim, không nằm trong thư mục ảnh bài học
const used = [...new Set(sections.flatMap((s) => s.units.flatMap((u) => [...u.matchAll(/src="assets\/([^"]+)"/g)].map((m) => m[1]!))))].filter((f) => !f.startsWith("phim-"));
// ảnh bìa: ảnh cảnh của bài khoá đầu tiên
const coverImage = used[1] ?? used[0];
// ảnh minh hoạ cho các trang đầu: ảnh đầu của bài khoá 1 (cảnh hành lang) cho trang hướng dẫn, mấy ảnh khác thành hàng tròn ở mục lục
const guideFig = /<img src="assets\/((?!phim-)[^"]+)"[^>]*>\s*(?:<figcaption>(.*?)<\/figcaption>)?/s.exec((sections[3]?.units ?? []).join(""));
const thumbs = used.filter((f) => f !== coverImage).slice(0, 5);
const orn = '<div class="orn"><i></i></div>';

mkdirSync(join(out, "assets"), { recursive: true });
const missing: string[] = [];
for (const file of used) {
  const from = join(assets, file);
  if (existsSync(from)) copyFileSync(from, join(out, "assets", file));
  else missing.push(file);
}
if (missing.length) throw new Error(`thiếu ${missing.length} ảnh trong ${assets}: ${missing.join(", ")}`);
// tiếng đọc của nút Nghe: assets/hear-<khoá>.mp4 (assemble.py chép sang audio/<khoá>.mp4, reader.js phát)
const keys = [...new Set(sections.flatMap((s) => s.units.flatMap((u) => [...u.matchAll(/data-audio="([^"]+)"/g)].map((m) => m[1]!))))];
const noAudio = keys.filter((k) => !existsSync(join(audio, `hear-${k}.mp4`)));
if (noAudio.length) throw new Error(`thiếu ${noAudio.length} tệp tiếng đọc trong ${audio} (hear-<khoá>.mp4): ${noAudio.slice(0, 5).join(", ")}…`);
for (const k of keys) copyFileSync(join(audio, `hear-${k}.mp4`), join(out, "assets", `hear-${k}.mp4`));
// ảnh chờ của phim: assets/phim-<mã>.jpg (assemble.py lấy làm ảnh chờ); tệp mp4 để ở thư mục phim cho assemble.py
for (const id of Object.values(films)) copyFileSync(join(filmsDir!, `${id}.jpg`), join(out, "assets", `phim-${id}.jpg`));
for (const f of ["book.css", "paginate.js", "render.py", "fonts.json"]) copyFileSync(join(here, f), join(out, f));

const toc = sections
  .map((s) => `<li><span class="t"><b>${esc(s.zh)}</b> ${esc(s.vi)}</span><i></i><span class="p" data-toc="${s.id}"></span></li>`)
  .join("");
const tocRows = toc + `<li><span class="t"><b>索引</b> Chỉ mục từ</span><i></i><span class="p" data-toc="index"></span></li>`;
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
      <div class="label"><h1>HSK ${level}</h1><p class="sub">Quyển ${volume}: ${esc(name)}</p></div>
      ${coverImage ? `<img class="cover-img" src="assets/${coverImage}" alt="">` : ""}
      <p class="pub">Limio · limio.vn</p>
    </div>
  </div>
  <div class="page title" data-page="2" data-fixed="1">
    <div class="frame"></div><div class="body center">
      <p class="lv">${esc(topicZh.trim())}</p>
      ${orn}
      <h1>Tiếng Trung chuẩn HSK 3.0 · Cấp ${level}</h1>
      <p class="sub">Mai ở Thành Đô</p>
      <p class="what">Quyển ${volume}: ${esc(name)}</p>
      <p class="seal" aria-hidden="true">学</p>
      <p class="who">Limio</p>
    </div>
  </div>
  <div class="page plate" data-page="3" data-fixed="1">
    <div class="frame"></div><div class="folio">3</div><div class="body center">
      <div class="own"><p>Sách này của</p><span></span></div>
      ${orn}
      <p class="credit"><i>HSK ${level} · Quyển ${volume}: ${esc(name)}.</i><br>Limio, limio.vn. Tháng 12 năm 2026.</p>
      <p class="credit">Cả khoá học, với bài tập chấm điểm, hội thoại và phim, ở ${esc(courseUrl.replace(/^https?:\/\//, ""))}.</p>
      <p class="made">Nội dung do Limio biên soạn theo đại cương HSK 3.0. Hình ảnh, phim và giọng đọc được tạo bằng công cụ AI.<br>Chữ: Noto Serif SC, Noto Sans.</p>
    </div>
  </div>
  <div class="page guide" data-page="4" data-fixed="1">
    <div class="frame"></div><div class="folio">4</div><div class="body"><h2>Cách dùng sách này</h2>${orn}
      <ul class="how-list">
        <li><span class="mark"><ruby>你好<rt>nǐ hǎo</rt></ruby></span><span><b>Chữ Hán có pinyin ngay trên đầu.</b> Đọc to theo pinyin, rồi che pinyin đi và đọc lại.</span></li>
        <li><span class="mark">★</span><span><b>Từ có dấu sao là từ cần nhớ ngay.</b> Học chúng trước, các từ còn lại học dần.</span></li>
        <li><span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.500v5h3.600L11 18.500v-13L6.600 9.500z"/></svg></span><span><b>Nghe.</b> Đọc trên màn hình thì bấm biểu tượng loa cạnh từ, câu ví dụ và lời thoại để nghe giọng chuẩn. Sách in thì quét mã QR ở cuối bài.</span></li>
        <li><span class="mark">复习</span><span><b>Ôn sau 1 ngày.</b> Cuối mỗi bài có trang để che nghĩa và viết lại. Ôn tiếp sau 3, 7, 14 và 30 ngày: nhớ lâu hơn nhiều so với học dồn một buổi.</span></li>
        <li><span class="mark">索引</span><span><b>Chỉ mục từ</b> ở cuối sách giúp tra nhanh từ đã học, xếp theo pinyin.</span></li>
      </ul>
      <div class="scan-row">${qrBlock(qr, `hk${level}`, "Cả khoá học trên web", "Bài tập có chấm điểm, nghe hội thoại và xem phim.")}</div>
      ${guideFig ? `<figure class="framed"><img src="assets/${guideFig[1]}" alt="">${guideFig[2] ? `<figcaption>${guideFig[2]}</figcaption>` : ""}</figure>` : ""}
    </div>
  </div>
  <div class="page path" data-page="5" data-fixed="1">
    <div class="frame"></div><div class="folio">5</div><div class="body"><h2>Một bài khoá học thế nào</h2>${orn}
      <ol class="steps">
        <li><b><span>情景</span> Tình huống</b>Đọc vài dòng và xem phim (bài nào có phim): Mai đang ở đâu, nói chuyện với ai.</li>
        <li><b><span>对话</span> Hội thoại</b>Nghe hai đoạn A và B, bấm loa nghe từng câu, đọc theo.</li>
        <li><b><span>生词</span> Từ mới</b>Học từ có dấu sao trước. Mỗi từ có câu ví dụ và cách đọc.</li>
        <li><b><span>语法</span> Ngữ pháp</b>Một, hai điểm ngắn, mỗi điểm có ví dụ lấy từ chính hội thoại.</li>
        <li><b><span>文化</span> Văn hoá</b>Một hộp nhỏ: người Trung Quốc chào hỏi, ăn uống, mua bán thế nào.</li>
        <li><b><span>复习</span> Ôn</b>Che cột nghĩa, nhớ lại rồi viết. Làm ngay sau bài, rồi ôn lại theo lịch dưới đây.</li>
      </ol>
      <h3 class="plan-h">Lịch ôn</h3>
      <div class="plan"><div><b>1</b>ngày</div><div><b>3</b>ngày</div><div><b>7</b>ngày</div><div><b>14</b>ngày</div><div><b>30</b>ngày</div></div>
      <p class="plan-note">Ôn ngắn nhiều lần, cách quãng, nhớ lâu hơn học dồn một buổi. Mỗi lần chỉ cần che nghĩa, nhớ lại, rồi kiểm tra.</p>
    </div>
  </div>
  <div class="page toc" data-page="6" data-fixed="1">
    <div class="frame"></div><div class="folio">6</div><div class="body"><h2>Mục lục</h2>${orn}<ol class="contents">${tocRows}</ol>
      <p class="fine">Bài tập có chấm điểm, nghe hội thoại và xem phim nằm trên web: ${esc(courseUrl.replace(/^https?:\/\//, ""))}.</p>
      ${thumbs.length ? `<div class="thumbs">${thumbs.map((f) => `<img src="assets/${f}" alt="">`).join("")}</div>` : ""}</div>
  </div>
</div>
<template id="tail-closing"><div class="page closing" data-fixed="1"><div class="frame"></div><div class="folio"></div><div class="body">
  <h2>Học tiếp trên web</h2>${orn}
  <p class="lead">Sách này là một chủ đề của khoá HSK ${level}. Trên Limio em làm bài tập có chấm điểm từng câu, nghe hội thoại, xem phim và ôn từ theo lịch nhớ.</p>
  ${qrBlock(qr, `hk${level}`, "Mở khoá HSK " + level, "limio.vn", "tall")}
  <p class="fine">Cảm ơn em đã học cùng Mai và gia đình họ Chu.</p>
</div></div></template>
<template id="tail-back"><div class="page backcover" data-fixed="1"><div class="back-in">
  <p class="zh">汉语</p>
  <p class="line">HSK ${level} · Quyển ${volume}<br>${esc(name)}</p>
  <p class="pub">Limio · limio.vn</p>
</div></div></template>
<div id="flow">
${flow}
</div>
<script src="paginate.js"></script>
</body></html>
`;
writeFileSync(join(out, "book.html"), html);
// reader (assemble.py) đọc quiz.json: sách HSK không có quiz trên trang, bài tập ở web
const filmTitles = Object.fromEntries(Object.entries(films).map(([i, id]) => [id, ((chapter.lessons[Number(i)]!.items.find((it) => it.type === "video")!.payload as { title?: string }).title ?? "Phim của bài").replace(/^Phim:\s*/, "")]));
writeFileSync(join(out, "quiz.json"), JSON.stringify({ films: filmTitles, review: 0, idioms: [] }));
// giao diện máy đọc (dùng chung với sách Idioms) đổi sang tiếng Việt; khoá lưu trạng thái đọc riêng từng quyển, vì mọi sách
// ở cùng một địa chỉ limio.vn và dùng chung localStorage
const ui = JSON.parse(readFileSync(join(here, "ui.json"), "utf8"));
const prefix = `hsk${level}-q${volume}-`;
ui.replace = { ...ui.replace, "<h1>English Idioms</h1>": `<h1>HSK ${level} · Quyển ${volume}</h1>`, "idioms-": prefix, "English-Idioms-Book-1.pdf": `HSK-${level}-Quyen-${volume}.pdf` };
writeFileSync(join(out, "ui.json"), JSON.stringify(ui, null, 2));
console.log(`đã dựng ${join(out, "book.html")}: ${sections.length} bài, ${used.length} ảnh, ${keys.length} tiếng đọc, ${Object.keys(films).length} phim`);
