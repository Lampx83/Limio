/**
 * Sách lật HSK: biến nội dung một Chủ đề của khoá (xuất bằng export.sql) thành HTML trang sách.
 * Trang không dàn tay: mỗi bài là một chuỗi "đơn vị" không bẻ đôi (một lượt thoại, một thẻ từ, một đoạn chữ…); paginate.js
 * trong book.html đo chiều cao rồi xếp đơn vị vào từng trang. Chạy trong trình duyệt (render.py) nên phông và chiều cao là thật.
 */

export type Turn = { text: string; reading?: string; speaker?: string; translation?: string; audioUrl?: string };
export type VocabItem = { term: string; reading?: string; meaning?: string; example?: string; exampleReading?: string; exampleMeaning?: string; note?: string; audioUrl?: string; exampleAudioUrl?: string };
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

/** Tên tệp tiếng đọc trong đường dẫn /api/lesson-media/audio/<tên>.mp3 → khoá của nút Nghe (sách lưu thành audio/<khoá>.mp4). */
export const audioKey = (url?: string): string | null => /\/audio\/([^"'?#/]+?)(?:\.\w+)?$/.exec(url ?? "")?.[1] ?? null;

const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.500v5h3.600L11 18.500v-13L6.600 9.500z"/><path d="M14 9a4 4 0 0 1 0 6M16.500 6.500a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
/** Nút nghe: chỉ hiện và bấm được ở bản đọc trên màn hình (bản in vẫn chừa chỗ để trang không xê dịch). */
export const hear = (url?: string): string => {
  const key = audioKey(url);
  return key ? `<span class="hear" data-audio="${esc(key)}" role="button" aria-label="Nghe">${SPEAKER}</span>` : "";
};

export function turnUnit(t: Turn): string {
  return unit("turn", `${t.speaker ? `<b class="who">${esc(t.speaker)}</b>` : ""}<p class="zh">${esc(t.text)}${hear(t.audioUrl)}</p>${pinyinOf(t.reading)}${t.translation ? `<p class="vi">${esc(t.translation)}</p>` : ""}`);
}

export function vocabUnit(v: VocabItem): string {
  const example = v.example
    ? `<div class="ex"><p class="zh2">${esc(v.example)}${hear(v.exampleAudioUrl)}</p>${pinyinOf(v.exampleReading)}${v.exampleMeaning ? `<p class="vi">${esc(v.exampleMeaning)}</p>` : ""}</div>`
    : "";
  const note = v.note ? `<p class="note">${esc(v.note.replace(/^⭐\s*Cần nhớ ngay\.?\s*/, ""))}</p>` : "";
  const star = v.note?.startsWith("⭐") ? `<i class="star" title="Cần nhớ ngay">★</i>` : "";
  return unit(
    "word",
    `<div class="head"><span class="term">${esc(v.term)}</span>${star}<span class="rd">${esc(v.reading ?? "")}</span>${hear(v.audioUrl)}</div><p class="mean">${esc(v.meaning ?? "")}</p>${example}${note}`,
    ` data-term="${esc(v.term)}" data-py="${esc(v.reading ?? "")}"`,
  );
}

/** Phần "Làm bài tập trên web" ở cuối mỗi bài: ô bấm mở đúng khoá trên limio.vn. */
export function webUnit(url: string, what: string): string {
  return unit("web", `<a class="webtile" data-link="${esc(url)}" href="${esc(url)}"><b>Làm bài trên web</b><span>${esc(what)}</span><em>${esc(url.replace(/^https?:\/\//, ""))}</em></a>`);
}

const OPEN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h11v11h-2.600V9.400L6.800 19 5 17.200 14.600 7.600H8z"/></svg>`;

/** Một chỗ, hai bản (cùng khuôn sách Idioms): bản in là mã QR; bản đọc trên màn hình là nút «Mở» bấm ngay trên trang. */
export function qrBlock(qr: (code: string) => string, code: string, title: string, line: string, extra = ""): string {
  return `<div class="qr scan ${extra}" data-link="https://limio.vn/q/${code}"><div class="qr-code">${qr(code)}<span class="qr-play">${OPEN_ICON}<b>Mở</b></span></div><div class="qr-text"><strong>${esc(title)}</strong><span>${esc(line)}</span><span class="qr-url">limio.vn/q/${code}</span></div></div>`;
}

/** Phim của bài trên trang: ảnh chờ có nút Phát (bản đọc trên màn hình bấm để xem ngay trong sách); bản in ghi cách xem trên web. */
export function filmUnit(id: string, title: string, caption?: string): string {
  return unit(
    "film",
    `<figure data-video="${esc(id)}"><div class="poster"><img src="assets/phim-${esc(id)}.jpg" alt="${esc(title)}"><span class="play" aria-hidden="true"></span></div><figcaption><b>${esc(title)}</b>${caption ? ` ${esc(caption)}` : ""}</figcaption></figure>`,
  );
}

const CARD = 6;
/**
 * Trang «Ôn sau 1 ngày» cuối mỗi bài có từ mới: che nghĩa, nhìn chữ và pinyin rồi viết lại nghĩa vào dòng kẻ (bản đọc trên màn hình
 * gõ ngay được), thêm vài dòng cho câu của mình, và ô đánh dấu lịch ôn 1-3-7-14-30 ngày như sách Idioms.
 * `data-newpage` buộc paginate.js bắt đầu trang mới.
 */
export function reviewUnits(words: VocabItem[], key: string): string[] {
  if (!words.length) return [];
  const picked = words.slice(0, 10);
  const rows = picked.map((w, k) =>
    unit("rrow", `<span class="t">${esc(w.term)}</span><span class="r">${esc(w.reading ?? "")}</span><div class="ruled" data-write="${key}.w${k + 1}"><i></i></div>`),
  );
  const days = [1, 3, 7, 14, 30].map((d) => `<span><u></u> ${d} ngày</span>`).join("");
  const head = unit(
    "review",
    `<h3 class="sec"><b>复习</b> Ôn sau 1 ngày</h3><p class="how">Che nghĩa đi. Nhìn chữ Hán và pinyin, nhớ lại rồi viết nghĩa vào dòng kẻ.</p><p class="days">Ôn lại sau: ${days}</p>`,
    ` data-newpage="1"`,
  );
  const mine = unit(
    "mine",
    `<h3 class="sec"><b>造句</b> Câu của tôi</h3><p class="how">Đặt một câu với từ em thích nhất bài này.</p><div class="ruled" data-write="${key}.s"><i></i><i></i><i></i></div>`,
  );
  return [head, ...rows, mine];
}

export type Section = { n: number; id: string; vi: string; zh: string; units: string[]; image?: string };

/** Dựng các đơn vị của một bài: đầu bài, rồi từng khối theo thứ tự trong khoá. `skip` là mã mục (h2 id gốc) không đưa vào sách. */
/** `films`: số thứ tự bài → mã phim đã chuẩn bị (mp4 + ảnh chờ); bài nào có phim thì phim nằm đúng chỗ khối video của bài. */
export type Ctx = { qr?: (code: string) => string; volume?: number; level?: number; films?: Record<number, string> };

export function lessonUnits(lesson: Lesson, n: number, courseUrl: string, ctx: Ctx = {}): Section {
  const { vi, zh } = splitTitle(lesson.title);
  const units: string[] = [];
  const words: VocabItem[] = [];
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
    } else if (item.type === "video" && ctx.films?.[n]) {
      const p = item.payload as { title?: string; caption?: string };
      units.push(filmUnit(ctx.films[n]!, (p.title ?? "Phim của bài").replace(/^Phim:\s*/, "Phim · "), p.caption));
    } else if (item.type === "vocab_list") {
      const p = item.payload as { items: VocabItem[] };
      units.push(...p.items.map(vocabUnit));
      words.push(...p.items);
    }
  }
  const hasPractice = lesson.items.some((i) => i.type === "exam_practice");
  const hasVideo = lesson.items.some((i) => i.type === "video");
  if (hasVideo && !ctx.films?.[n]) units.push(unit("note-web", `<p>Phim của bài này xem trên web, trong bài học tương ứng của khoá.</p>`));
  if (ctx.qr) units.push(...reviewUnits(words, `hsk${ctx.level ?? 1}q${ctx.volume ?? 1}.l${n}`));
  if (hasPractice) {
    const what = "Luyện tập, nghe hội thoại, chấm điểm từng câu";
    units.push(ctx.qr ? unit("web", qrBlock(ctx.qr, `hk${ctx.level ?? 1}q${ctx.volume ?? 1}l${n}`, "Làm bài trên web", what)) : webUnit(courseUrl, what));
  }
  return { n, id: `lesson-${n}`, vi, zh, units };
}
