/**
 * Sách lật HSK: biến nội dung một Chủ đề của khoá (xuất bằng export.sql) thành HTML trang sách.
 * Trang không dàn tay: mỗi bài là một chuỗi "đơn vị" không bẻ đôi (một lượt thoại, một thẻ từ, một đoạn chữ…); paginate.js
 * trong book.html đo chiều cao rồi xếp đơn vị vào từng trang. Chạy trong trình duyệt (render.py) nên phông và chiều cao là thật.
 */

export type Turn = { text: string; reading?: string; speaker?: string; translation?: string };
export type VocabItem = { term: string; reading?: string; meaning?: string; example?: string; exampleReading?: string; exampleMeaning?: string; note?: string };
export type Item =
  | { type: "richtext"; payload: { html: string } }
  | { type: "dialogue"; payload: { title?: string; turns: Turn[] } }
  | { type: "vocab_list"; payload: { title?: string; items: VocabItem[] } }
  | { type: "video" | "exam_practice" | string; payload: Record<string, unknown> };
export type Lesson = { title: string; description: string | null; items: Item[] };
export type Chapter = { module: string; lessons: Lesson[] };

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Chữ Hán kèm pinyin của nền tảng: `{{<span>字</span>^pīnyīn}}` → `<ruby>字<rt>pīnyīn</rt></ruby>`. */
export function ruby(html: string): string {
  return html.replace(/\{\{(.*?)\^(.*?)\}\}/g, (_m, zh: string, py: string) => `<ruby>${zh.replace(/<[^>]+>/g, "")}<rt>${py.replace(/<[^>]+>/g, "")}</rt></ruby>`);
}

/** "Bài khoá 1 · 课文1「你好，谢谢」" → phần Việt và phần Hán. */
export function splitTitle(title: string): { vi: string; zh: string } {
  const [vi, ...rest] = title.split("·").map((s) => s.trim());
  return { vi: vi ?? title, zh: rest.join(" · ") };
}

/** Tên tệp ảnh trong đường dẫn /api/lesson-media/images/<tên>. */
export const imageName = (src: string) => /\/images\/([^"'?#/]+)/.exec(src)?.[1] ?? null;

/**
 * Làm sạch HTML của khối richtext để đưa vào trang sách: bỏ style/aria/id/class, bỏ mục lục bài, bỏ liên kết (giữ chữ),
 * ảnh trỏ vào assets/, tiêu đề mục h2 thành h3 gọn (bỏ số thứ tự), chữ Hán kèm pinyin thành ruby.
 */
export function cleanHtml(html: string): string {
  let h = html;
  h = h.replace(/<nav\b[\s\S]*?<\/nav>/g, "");
  h = h.replace(/<(\w+)([^>]*)>/g, (_m, tag: string, attrs: string) => {
    const keep: string[] = [];
    const src = /\ssrc="([^"]*)"/.exec(attrs)?.[1];
    const alt = /\salt="([^"]*)"/.exec(attrs)?.[1];
    if (tag === "img" && src) {
      const name = imageName(src);
      keep.push(`src="${name ? `assets/${name}` : src}"`);
      if (alt) keep.push(`alt="${alt}"`);
    }
    if (tag === "td" || tag === "th") for (const k of ["colspan", "rowspan"]) { const v = new RegExp(`\\s${k}="(\\d+)"`).exec(attrs)?.[1]; if (v) keep.push(`${k}="${v}"`); }
    return `<${tag}${keep.length ? ` ${keep.join(" ")}` : ""}>`;
  });
  h = h.replace(/<a>([\s\S]*?)<\/a>/g, "$1");
  h = h.replace(/<div><\/div>/g, "");
  // h2 "<span>1</span><span><span>情景</span> · Tình huống</span>": bỏ số thứ tự đứng riêng, tách phần Hán và phần Việt
  h = h.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
    const text = inner.replace(/^<span>\d+<\/span>/, "");
    const zh = /<span>([^<]*[一-鿿][^<]*)<\/span>/.exec(text)?.[1];
    let plain = text.replace(/<[^>]+>/g, "");
    if (zh) plain = plain.replace(zh, "");
    plain = plain.replace(/^[\s·]+/, "").trim();
    return `<h3 class="sec">${zh ? `<b>${zh}</b> ` : ""}${plain}</h3>`;
  });
  return ruby(h);
}

/** Tách HTML đã làm sạch thành các khối cấp cao nhất (đoạn, danh sách, bảng, hộp, ảnh…) để mỗi khối là một đơn vị trang. */
export function topLevelBlocks(html: string): string[] {
  const out: string[] = [];
  let i = 0;
  const VOID = new Set(["img", "br", "hr"]);
  while (i < html.length) {
    if (html[i] !== "<") {
      const next = html.indexOf("<", i);
      const text = html.slice(i, next < 0 ? undefined : next).trim();
      if (text) out.push(`<p>${text}</p>`);
      if (next < 0) break;
      i = next;
      continue;
    }
    const open = /^<(\w+)[^>]*>/.exec(html.slice(i));
    if (!open) break;
    const tag = open[1]!;
    if (VOID.has(tag)) { out.push(open[0]); i += open[0].length; continue; }
    let depth = 0, j = i;
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "g");
    re.lastIndex = i;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      depth += m[1] ? -1 : 1;
      j = re.lastIndex;
      if (depth === 0) break;
    }
    out.push(html.slice(i, j));
    i = j;
  }
  return out.filter((b) => b.replace(/<[^>]+>/g, "").trim() || /<img/.test(b));
}

const unit = (cls: string, inner: string, extra = "") => `<div class="unit ${cls}"${extra}>${inner}</div>`;
const pinyinOf = (s?: string) => (s ? `<p class="py">${esc(s)}</p>` : "");

export function turnUnit(t: Turn): string {
  return unit("turn", `${t.speaker ? `<b class="who">${esc(t.speaker)}</b>` : ""}<p class="zh">${esc(t.text)}</p>${pinyinOf(t.reading)}${t.translation ? `<p class="vi">${esc(t.translation)}</p>` : ""}`);
}

export function vocabUnit(v: VocabItem): string {
  const example = v.example
    ? `<div class="ex"><p class="zh2">${esc(v.example)}</p>${pinyinOf(v.exampleReading)}${v.exampleMeaning ? `<p class="vi">${esc(v.exampleMeaning)}</p>` : ""}</div>`
    : "";
  const note = v.note ? `<p class="note">${esc(v.note.replace(/^⭐\s*Cần nhớ ngay\.?\s*/, ""))}</p>` : "";
  const star = v.note?.startsWith("⭐") ? `<i class="star" title="Cần nhớ ngay">★</i>` : "";
  return unit("word", `<div class="head"><span class="term">${esc(v.term)}</span>${star}<span class="rd">${esc(v.reading ?? "")}</span></div><p class="mean">${esc(v.meaning ?? "")}</p>${example}${note}`);
}

/** Phần "Làm bài tập trên web" ở cuối mỗi bài: ô bấm mở đúng khoá trên limio.vn. */
export function webUnit(url: string, what: string): string {
  return unit("web", `<a class="webtile" data-link="${esc(url)}" href="${esc(url)}"><b>Làm bài trên web</b><span>${esc(what)}</span><em>${esc(url.replace(/^https?:\/\//, ""))}</em></a>`);
}

export type Section = { n: number; id: string; vi: string; zh: string; units: string[]; image?: string };

/** Dựng các đơn vị của một bài: đầu bài, rồi từng khối theo thứ tự trong khoá. `skip` là mã mục (h2 id gốc) không đưa vào sách. */
export function lessonUnits(lesson: Lesson, n: number, courseUrl: string): Section {
  const { vi, zh } = splitTitle(lesson.title);
  const units: string[] = [];
  let skipping = false;
  for (const item of lesson.items) {
    if (item.type === "richtext") {
      const raw = (item.payload as { html: string }).html;
      // bảng phân bố nội dung của cả khoá không thuộc một quyển: bỏ từ mục đó đến hết khối
      const cut = raw.search(/<h2[^>]*id="muc-bang-phan-bo-noi-dung"/);
      const html = cut >= 0 ? raw.slice(0, cut) : raw;
      for (const block of topLevelBlocks(cleanHtml(html))) {
        if (/<h3 class="sec">/.test(block) && skipping) skipping = false;
        if (!skipping) units.push(unit(/<img/.test(block) ? "figure" : /^<h3/.test(block) ? "sec" : "rich", block));
      }
    } else if (item.type === "dialogue") {
      const p = item.payload as { title?: string; turns: Turn[] };
      units.push(...p.turns.map(turnUnit));
    } else if (item.type === "vocab_list") {
      const p = item.payload as { items: VocabItem[] };
      units.push(...p.items.map(vocabUnit));
    }
  }
  const hasPractice = lesson.items.some((i) => i.type === "exam_practice");
  const hasVideo = lesson.items.some((i) => i.type === "video");
  if (hasVideo) units.push(unit("note-web", `<p>Phim của bài này xem trên web, trong bài học tương ứng của khoá.</p>`));
  if (hasPractice) units.push(webUnit(courseUrl, "Luyện tập, nghe hội thoại, chấm điểm từng câu"));
  return { n, id: `lesson-${n}`, vi, zh, units };
}
