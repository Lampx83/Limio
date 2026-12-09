/**
 * Dựng sách Vietnamese Idioms Book 1 (bài mở đầu + năm bài, 30 câu) thành HTML để in và để làm sách lật.
 * Dùng lại phông trang, khung, bìa vải và bộ dựng ảnh trang của sách English Idioms (../../english-idioms/book),
 * nhưng đọc thẳng dữ liệu nguồn (book1.json, lessons/bai-0N.json, nhan-vat.json) thay vì HTML của khoá.
 *
 *   cd apps/web && npx tsx scripts/content/vietnamese-idioms/book/vi-book.ts --assets <ảnh> --out <thư mục dựng>
 *
 * Thư mục ảnh: sNN.webp (tranh cảnh thành ngữ NN), char-<id>.webp (chân dung nhân vật). Ảnh nào chưa có thì trang giữ
 * khung "tranh đang được vẽ" (chỉ là bản nháp: sách chính thức phải đủ ảnh, kiểm bằng --strict).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { box, esc, fleuron, renderPages, type Page } from "../../english-idioms/book/layout";
import { coverWall, COVER_CLOTHS } from "../../english-idioms/book/volume";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..");

export const BOOK_NAME = "Thành ngữ Việt";
/** Tác giả, viết có dấu (sách tiếng Anh viết không dấu, xem AUTHORS trong english-idioms/book/volume.ts). Thầy dặn 08/12/2026. */
export const TAC_GIA = ["Phạm Xuân Lâm", "Nguyễn Thị Huyền", "Phạm Thảo", "Nguyễn Đình Báu"];
export const FONTS = "Playfair+Display&family=Lora:ital,wght@0,400;0,700;1,400&family=Be+Vietnam+Pro:wght@400;600;700";
export const FONT_FAMILIES = ["Playfair Display", "Lora", "Be Vietnam Pro"];

type Idiom = {
  n: number; lesson: number; idiom: string; type: string; meaning_vi: string; literal_vi: string; m_en: string; near?: boolean;
  register: string; e: [string, string][]; tip: string;
};
type Lesson = { n: number; topic: string; vi: string; hook: string; story: string[]; discuss: string; speak: [string, string]; summary: string[]; idioms: Idiom[] };
type Person = { id: string; ten: string; tuoi: string; vai: string; cau_cua_mieng?: string[] };

export function loadSource() {
  const read = (p: string) => JSON.parse(readFileSync(join(SRC, p), "utf8"));
  const book = read("book1.json");
  const facts = new Map<number, Record<string, unknown>>(book.idioms.map((i: { n: number }) => [i.n, i]));
  const lessons: Lesson[] = [1, 2, 3, 4, 5].map((n) => {
    const les = read(`lessons/bai-0${n}.json`);
    return { ...les, idioms: les.idioms.map((it: { n: number }) => ({ ...facts.get(it.n), ...it })) } as Lesson;
  });
  return { volume: book.volume as { number: number; name: string }, lessons, cast: read("nhan-vat.json").nhan_vat as Person[] };
}

/** **đậm** thành <strong>, «trích» giữ nguyên; thoát ký tự HTML trước. */
export const rich = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");

/** Hộp mẹo: "!" là cảnh báo, "~" là ghi chú, còn lại là Cách nhớ. */
export function tipBox(t: string): string {
  if (t.startsWith("!")) return box("Cảnh báo", rich(t.slice(1).trim()), "warm");
  if (t.startsWith("~")) return box("Ghi chú", rich(t.slice(1).trim()));
  return box("Cách nhớ", rich(t.replace(/^Cách nhớ:\s*/, "")));
}

/** Chia các đoạn chuyện vào các trang, không cắt giữa đoạn; số trang theo ngân sách chữ, rồi chia đều để trang nào cũng đầy. */
export function paginate(paragraphs: string[], budget: number): string[][] {
  const total = paragraphs.reduce((n, p) => n + p.length, 0);
  const count = Math.max(1, Math.ceil(total / budget));
  const target = total / count;
  const pages: string[][] = [];
  let cur: string[] = [], size = 0;
  for (const p of paragraphs) {
    if (cur.length && pages.length < count - 1 && size + p.length / 2 > target) { pages.push(cur); cur = []; size = 0; }
    cur.push(p); size += p.length;
  }
  if (cur.length) pages.push(cur);
  return pages;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const ACCENTS = ["#0f5e57", "#1b2a6b", "#7a3a22", "#7b2b3a", "#47306f"];

/** `filmed(n)`: thành ngữ n đã có phim; tranh của trang thành ngữ thành khung phim (bản đọc online bấm vào tranh để xem, như sách English). */
export function buildPages(
  src: ReturnType<typeof loadSource>, has: (file: string) => boolean, filmed: (n: number) => boolean = () => false,
): { pages: Page[]; missing: string[] } {
  const { volume, lessons, cast } = src;
  const missing: string[] = [];
  const picture = (n: number, cls = "") => {
    const file = `s${pad2(n)}.webp`;
    if (has(file)) return `<img class="vi-pic ${cls}" src="assets/${file}" alt="">`;
    missing.push(file);
    return `<div class="vi-pic vi-pending ${cls}"><span>Tranh đang được vẽ</span></div>`;
  };
  const filmOf = (n: number) =>
    filmed(n) && has(`s${pad2(n)}.webp`)
      ? `<figure class="vi-film" data-video="v${pad2(n)}" data-onpage>${picture(n)}<figcaption class="for-screen">▶ Bấm vào tranh để xem phim</figcaption></figure>`
      : picture(n);
  /** Tranh nhỏ của một thành ngữ (cho trang mở bài và trang chuyện); chưa có ảnh thì ô trống nhạt. */
  const thumb = (n: number, name: string) => {
    const file = `s${pad2(n)}.webp`;
    return `<figure>${has(file) ? `<img src="assets/${file}" alt="">` : `<div class="vi-pending"></div>`}<figcaption>${esc(name)}</figcaption></figure>`;
  };
  const face = (id: string) => (has(`char-${id}.webp`) ? `<img src="assets/char-${id}.webp" alt="">` : `<span class="vi-nophoto"></span>`);
  const pages: Page[] = [];
  const mark = (name: string) => pages.length + 1 && name;
  const at: Record<string, number> = {};
  const add = (page: Page, name?: string) => { if (name) at[name] = pages.length + 1; pages.push(page); };

  // ── Phần đầu sách ─────────────────────────────────────────────
  const heroFile = has("char-bong.webp") ? "assets/char-bong.webp" : has("s01.webp") ? "assets/s01.webp" : "";
  add({
    cls: `cloth cloth${((volume.number - 1) % COVER_CLOTHS) + 1}`, folio: false, frame: false,
    art: `${coverWall(volume)}<div class="cover-label">${heroFile ? `<img class="plate wide" src="${heroFile}" alt="">` : ""}
      <div class="cover-ttl"><h1>${BOOK_NAME}</h1><i class="cover-rule"></i><p>Book ${volume.number}: ${esc(volume.name.replace(/\s*\(tên làm việc\)/, ""))}</p><p class="cover-author">${TAC_GIA.map((a) => `<span>${a}</span>`).join("")}</p></div></div>`,
  });
  add({ cls: "cover-in", folio: false, frame: false, body: "" });
  add({
    cls: "title-page", folio: false,
    body: `<h1>${BOOK_NAME}</h1><p class="sub">Học cùng nhà Bống ở một ngõ nhỏ Hà Nội</p>${fleuron("sprig")}
      <p class="what">Book ${volume.number}: ${esc(volume.name.replace(/\s*\(tên làm việc\)/, ""))}</p><p class="who">${TAC_GIA.map((a) => `<span>${a}</span>`).join("")}</p><p class="house">Limio</p>`,
  });
  add({
    cls: "imprint", folio: false,
    body: `<div class="ex-libris"><p>Quyển sách này của</p><i></i></div>${fleuron("sprig")}
      <div class="notes"><p><em>${BOOK_NAME}. Book ${volume.number}.</em><br>Tác giả: ${TAC_GIA.slice(0, -1).join(", ")} và ${TAC_GIA.at(-1)}.<br>Tháng 12 năm 2026. Limio, limio.vn.</p>
      <p>Bản nháp: tên sách, tên nhân vật và nội dung còn đang chờ duyệt. Chưa có người bản ngữ soát.</p>
      <p>Tranh, phim và âm thanh làm với Vidgen, vidgen.vn.</p>
      <p>Chữ: Playfair Display, Lora, Be Vietnam Pro.</p></div>`,
  });
  const contentsAt = pages.length + 1;
  add({ cls: "contents-page vi-contents", head: BOOK_NAME, title: "Mục lục", body: "@@CONTENTS@@" }, "contents");
  add({
    cls: "vi-cast", head: BOOK_NAME, title: "Gặp nhà Bống",
    body: `<h2>Gặp nhà Bống</h2>${fleuron("sprig")}<p class="lede">Cả sách xoay quanh một gia đình ở Hà Nội, năm tuần trước Tết.</p>
      <div class="cast">${cast.map((p) => `<figure>${face(p.id)}<figcaption><strong>${esc(p.ten)}</strong><span>${esc(p.vai)}</span></figcaption></figure>`).join("")}</div>`,
  }, "cast");
  add({
    cls: "vi-how", head: BOOK_NAME, title: "Cách học một bài",
    body: `<h2>Cách học một bài</h2>${fleuron("sprig")}
      <ol class="steps"><li><strong>Đoán trước (1 phút).</strong> Nhìn sáu câu, đoán nghĩa. Sai cũng không sao.</li>
      <li><strong>Đọc chuyện (5 phút).</strong> Chuyện ngắn trong ngõ, có đủ sáu câu trong ngữ cảnh.</li>
      <li><strong>Đọc từng câu (12 phút).</strong> Nghĩa, ví dụ và hộp Cách nhớ.</li>
      <li><strong>Ôn nhanh (1 phút).</strong> Bảng thành ngữ và nghĩa.</li>
      <li><strong>Nói thử, viết thử (3 phút).</strong> Tự đặt một câu về chính bạn. Không bỏ qua bước này.</li></ol>
      ${box("Quy tắc vàng", "Cố nhớ ra câu trả lời <strong>trước</strong>, xem đáp án <strong>sau</strong>. Cố nhớ mà sai vẫn nhớ lâu hơn là chỉ đọc lại.")}
      ${box("Nghĩa đen hay nghĩa bóng?", "Thành ngữ không dịch từng chữ được. Gặp một cụm nghe vô lý, hãy nghĩ ngay: đây có thể là thành ngữ. Bống luôn hỏi đúng câu đó.", "warm")}`,
  }, "how");

  // ── Năm bài ───────────────────────────────────────────────────
  lessons.forEach((les, li) => {
    const accent = ACCENTS[li % ACCENTS.length]!;
    const head = `Bài ${les.n} · ${les.topic}`;
    add({
      cls: "vi-opener", head, accent, title: esc(head),
      body: `<p class="numeral">Bài ${les.n}</p><h2>${esc(les.topic)}</h2><p class="lede">${esc(les.vi)}</p>${fleuron("sprig")}
        <p class="hook">${rich(les.hook)}</p>
        <ol class="six">${les.idioms.map((it) => `<li>${esc(it.idiom)}</li>`).join("")}</ol>
        <div class="thumbs six-thumbs">${les.idioms.map((it) => thumb(it.n, it.idiom)).join("")}</div>
        `,
    }, `lesson-${les.n}`);
    paginate(les.story, 1450).forEach((ps, k, all) => {
      // mỗi trang chuyện có tranh của những câu kể ở trang đó (chia đều sáu câu cho các trang)
      const per = Math.ceil(les.idioms.length / all.length);
      const shown = les.idioms.slice(k * per, (k + 1) * per);
      add({
        cls: "vi-story", head, accent,
        body: `${k === 0 ? `<h3>Chuyện trong ngõ</h3>` : ""}${ps.map((p) => `<p>${rich(p)}</p>`).join("")}
          <div class="thumbs">${shown.map((it) => thumb(it.n, it.idiom)).join("")}</div>`,
      });
    });
    les.idioms.forEach((it, i) => {
      add({
        cls: "vi-idiom", head, accent, title: esc(it.idiom), marks: [it.idiom],
        body: `${filmOf(it.n)}<p class="tag">${it.type === "TgN" ? "Tục ngữ" : "Thành ngữ"} · ${i + 1} / 6</p>
          <h2 class="${it.idiom.length > 26 ? "long" : ""}">${esc(it.idiom)}</h2>
          <p class="meaning">${esc(it.meaning_vi.replace(/\.$/, ""))}.</p>
          <p class="en"><span>English</span> ${esc(it.near ? "Gần nghĩa, không phải câu tương đương chính thức. " : "")}${esc(it.m_en)} <em>${esc(it.register)}</em></p>
          <p class="literal"><span>Nghĩa đen</span> ${esc(it.literal_vi.replace(/\.$/, ""))}.</p>
          <ul class="examples">${it.e.map(([vi, en]) => `<li>${rich(vi)} <em>(${esc(en)})</em></li>`).join("")}</ul>${tipBox(it.tip)}`,
      }, `idiom-${it.n}`);
    });
    add({
      cls: "vi-review", head, accent,
      body: `<h2>Ôn nhanh</h2><table><thead><tr><th>Thành ngữ</th><th>Nghĩa</th></tr></thead><tbody>${les.idioms
        .map((it) => `<tr><td><strong>${esc(it.idiom)}</strong></td><td>${esc(it.meaning_vi.replace(/\.$/, ""))}</td></tr>`)
        .join("")}</tbody></table>
        <h2>Nói thử, viết thử</h2>${box("Thử thách 3 phút", rich(les.speak[0]), "warm")}
        <div class="own"><div></div></div>
        <p class="sample"><span>Viết xong rồi mới so với gợi ý:</span> <em>${esc(les.speak[1])}</em></p>
        ${box("Để bạn nghĩ", esc(les.discuss))}`,
    });
  });

  // ── Cuối sách ─────────────────────────────────────────────────
  add({
    cls: "dense vi-all", head: BOOK_NAME, title: "Ba mươi câu",
    body: `<h2>Ba mươi câu của Book ${volume.number}</h2><div class="all30">${lessons
      .map((l) => `<section><h3>Bài ${l.n}</h3><ol start="${l.idioms[0]!.n}">${l.idioms.map((it) => `<li>${esc(it.idiom)}<b>@@P${it.n}@@</b></li>`).join("")}</ol></section>`)
      .join("")}</div>`,
  }, "all30");
  while ((pages.length + 1) % 4 !== 0) add({ cls: "vi-notes", head: BOOK_NAME, body: `<h2>Ghi chú của bạn</h2>${fleuron("sprig")}<div class="own"><div></div></div>` });
  add({ cls: `cloth cloth${((volume.number - 1) % COVER_CLOTHS) + 1} cover-back`, folio: false, frame: false, art: `${coverWall(volume)}<div class="back-note"><p>Học thành ngữ bằng câu chuyện.</p><p>limio.vn</p></div>` });

  // điền mục lục và số trang
  const toc = [
    ["Gặp nhà Bống", "cast", ""], ["Cách học một bài", "how", ""],
    ...lessons.map((l) => [`Bài ${l.n}: ${l.topic}`, `lesson-${l.n}`, "lesson"]),
    ["Ba mươi câu", "all30", ""],
  ] as const;
  const entry = ([label, key, cls]: readonly [string, string, string]) => `<li class="${cls}"><span>${esc(label)}</span><i></i><b>${at[key]}</b></li>`;
  const fill = (s: string) => s.replace("@@CONTENTS@@", `<h2>Mục lục</h2>${fleuron("sprig")}<ol class="contents">${toc.map(entry).join("")}</ol>`).replace(/@@P(\d+)@@/g, (_, n: string) => String(at[`idiom-${n}`] ?? ""));
  void contentsAt; void mark;
  return { pages: pages.map((p) => ({ ...p, body: p.body ? fill(p.body) : p.body })), missing };
}

/** Bản đọc chữ lớn: mỗi trang một khối HTML đơn giản, lấy từ phần thân của trang. */
export function readingPages(pages: Page[]): string[] {
  return pages.map((p) => (p.body ? p.body.replace(/<figure class="fleuron[\s\S]*?<\/svg>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "") : `<h2>${BOOK_NAME}</h2>`));
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const assets = resolve(arg("assets") ?? "");
  const out = resolve(arg("out") ?? "");
  const strict = process.argv.includes("--strict");
  const films = arg("films") ? resolve(arg("films")!) : undefined;
  if (!arg("assets") || !arg("out")) throw new Error("dùng: vi-book.ts --assets <thư mục ảnh> --out <thư mục dựng> [--films <thư mục vNN.mp4>] [--strict]");
  const src = loadSource();
  const filmed = (n: number) => !!films && existsSync(join(films, `v${pad2(n)}.mp4`));
  const { pages, missing } = buildPages(src, (f) => existsSync(join(assets, f)), filmed);
  if (strict && missing.length) throw new Error(`thiếu ${missing.length} ảnh: ${missing.join(", ")}`);
  mkdirSync(out, { recursive: true });
  cpSync(assets, join(out, "assets"), { recursive: true });
  cpSync(join(HERE, "..", "..", "english-idioms", "book", "book.css"), join(out, "book.css"));
  cpSync(join(HERE, "vi-book.css"), join(out, "vi-book.css"));
  cpSync(join(HERE, "..", "..", "english-idioms", "book", "render.py"), join(out, "render.py"));
  writeFileSync(join(out, "fonts.json"), JSON.stringify(FONT_FAMILIES));
  writeFileSync(join(out, "book.html"), renderPages(pages, `${BOOK_NAME}, Book ${src.volume.number}`, { lang: "vi", bookName: BOOK_NAME, fonts: FONTS, css: ["vi-book.css"] }));
  writeFileSync(join(out, "read.json"), JSON.stringify(readingPages(pages)));
  // phim nào có thì khai ở quiz.json (assemble.py chép vNN.mp4 + ảnh chờ vNN.jpg từ thư mục phim)
  const filmNames = Object.fromEntries(src.lessons.flatMap((l) => l.idioms).filter((it) => filmed(it.n)).map((it) => [`v${pad2(it.n)}`, it.idiom]));
  writeFileSync(join(out, "quiz.json"), JSON.stringify({ films: filmNames, review: 0, sets: {} }));
  console.log(`đã dựng ${join(out, "book.html")}: ${pages.length} trang; thiếu ảnh: ${missing.length}; phim: ${Object.keys(filmNames).length}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
