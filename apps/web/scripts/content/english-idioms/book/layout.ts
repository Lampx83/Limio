/**
 * Dàn trang sách mẫu (bài mở đầu + Bài 1): 36 trang khổ 190,5 × 235 mm, tràn lề 3 mm. Chữ lấy từ readBook();
 * ở đây chỉ có chữ của riêng cuốn sách (hướng dẫn quét mã, mục lục, bìa, lời tranh). Cùng một HTML dùng cho bản PDF
 * đi in và cho ảnh trang của sách lật: phần tử mang data-video / data-quiz trở thành vùng bấm được.
 * Tranh: assets/art-*.webp vẽ riêng cho sách (art.py, chỉnh giấy bằng art_prep.py); hoa văn khung vẽ bằng SVG ở đây.
 */
import type { Book, Idiom, Table } from "./content";
import { typesetHtml } from "./typeset";

export type Qr = (code: string) => string;

/** Khung phim không chữ làm ảnh chờ của ô phim trên trang (cảnh nghĩa đen), đã chọn bằng mắt. */
const STILLS = ["bai001a-lit-0096", "bai001b-lit-0096", "bai001c-lit-0096", "bai001d-lit-0048"];
const FILMS = ["bai001a", "bai001b", "bai001c", "bai001d"];
const FILM_CODES = ["ei1a", "ei1b", "ei1c", "ei1d"];
/** Vùng hình trong khung 1280×720 của từng phim (SKINS.view trong templates/rosie.js): sách lật phóng đúng vùng này vào khung tranh. */
const VIEWS = ["0 92 1280 536", "60 112 1160 486", "74 114 1132 474", "52 108 1176 492"];
const FACES = ["rosie", "arthur", "claire", "ben", "leo", "harper", "pike", "biscuit"];
/**
 * Mỗi thành ngữ một màu chương và một trang đứng trước câu chuyện. Có tranh vẽ riêng thì là trang tranh (minh hoạ tưởng
 * tượng, lời tranh phải nói vậy); chưa có thì là trang trích dẫn, câu trích chép nguyên văn từ chính câu chuyện.
 */
type Chapter = { accent: string; art: string; caption: string; quote: string; cite: string; motif: keyof typeof MOTIFS };
const CHAPTERS: Chapter[] = [
  { accent: "#8a5424", art: "newsboy", caption: "An American street in the 1920s, as our artist imagines it.", quote: "We’re a couple of smart cookies, hey?", cite: "Oakland Tribune, 4 June 1939", motif: "cookie" },
  { accent: "#93292f", art: "scribe", caption: "A medieval scribe at work by candlelight, as our artist imagines one.", quote: "as the apple of his eye", cite: "King James Bible, 1611, Deuteronomy 32:10", motif: "apple" },
  { accent: "#86640b", art: "harbour", caption: "Ships home from India, the road the word chiz may have taken. An imagined scene.", quote: "Roosevelt looks like the big cheese", cite: "An American newspaper, 1912", motif: "cheese" },
  { accent: "#34436f", art: "parade", caption: "Couch potatoes on parade, as our artist imagines them.", quote: "he called him the couch potato", cite: "On the day the name was coined, mid-1970s California", motif: "potato" },
];
/** Tranh vẽ riêng nào đã có trong thư mục ảnh. */
export type Has = (art: string) => boolean;
const LETTERS = "ABCD";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const joined = (s: string) => s.replace(/\s+·\s+/g, ", ");

/** Tô đậm thành ngữ trong câu, nhận cả đại từ thay cho one's và dạng số nhiều. */
export function markIdiom(sentence: string, name: string): string {
  const words = name.split(" ").map((w) => (w === "one's" ? "(?:my|your|his|her|its|our|their|one's|\\w+'s)" : w));
  return sentence.replace(new RegExp(`\\b${words.join("\\s+")}(?:es|s)?\\b`, "gi"), "<mark>$&</mark>");
}

const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l13-7.500z"/></svg>`;
const OPEN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h11v11h-2.600V9.400L6.800 19 5 17.200 14.600 7.600H8z"/></svg>`;

/** Một chỗ, hai bản (thầy, 05/12): bản in là mã QR; bản đọc online thay bằng nút vuông cùng cỡ để bấm ngay trên trang. */
function qrBlock(qr: Qr, code: string, title: string, line: string, hot: string, extra = "") {
  const [label, icon] = hot.startsWith("data-quiz") ? ["Quiz", PLAY_ICON] : hot ? ["Play", PLAY_ICON] : ["Open", OPEN_ICON];
  const target = hot || `data-link="https://limio.vn/q/${code}"`;
  return `<div class="qr ${extra}" ${target}><div class="qr-code">${qr(code)}<span class="qr-play">${icon}<b>${label}</b></span></div><div class="qr-text"><strong>${title}</strong><span>${line}</span><span class="qr-url">limio.vn/q/${code}</span></div></div>`;
}

function table(t: Table, cls = "") {
  return `<table class="${cls}"><thead><tr>${t.head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${t.rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

const box = (label: string, inner: string, cls = "") => `<aside class="box ${cls}"><h4>${label}</h4><div>${inner}</div></aside>`;
/** Mã bài trong khoá lưu chữ người học gõ ở bản điện tử. */
const LESSON = "l1";
/** Dòng kẻ: bản in viết tay; bản điện tử, sách lật đặt ô gõ đúng vào chỗ có data-write (thầy, 05/12). */
const ruled = (n: number, key: string) => `<div class="ruled" data-write="${LESSON}.${key}">${"<i></i>".repeat(n)}</div>`;

/** Bốn hoạ tiết nét của bài (bánh quy, quả táo, miếng phô mai, củ khoai), tâm ở gốc toạ độ, cỡ chừng 22 × 22. */
const MOTIFS = {
  cookie: `<path d="M9 1A9 9 0 1 1 1-9Q.6-6 3.4-5.2 3.200-2.200 6.200-2 6.400 1 9 1Z"/><path class="f" d="M-5-4l2.4-.6.4 2-2.2.8ZM1 2l2.2.2-.6 2.2-1.8-.8ZM-4 3l1.8.6-1 1.8-1.4-1ZM-1-1.5l1.4.2-.5 1.3Z"/>`,
  apple: `<path d="M0-5C3-8 10-7 9 1 8 8 4 11 0 8-4 11-8 8-9 1-10-7-3-8 0-5Z"/><path d="M0-5Q0-9 3-11M1-8Q5-10 7-8 4-5 1-8Z"/>`,
  cheese: `<path d="M-11 7V-1L6-8 11 0V7ZM-11-1 11 0"/><ellipse cx="-5" cy="3.5" rx="2" ry="1.8"/><ellipse cx="4.5" cy="3" rx="1.3" ry="1.2"/><ellipse cx="3" cy="-3" rx="1.8" ry=".8"/><path d="M-1 7a2 2 0 0 1 4 0"/>`,
  potato: `<path d="M-11 1C-11-5-6-7-1-5 3-3.500 6-7 9.500-4 12.500-1 11 5 6 6.500 2 8-3 6.500-6 7.500-9.500 8.500-11 5-11 1Z"/><path d="M-7-1q1.400-1.400 2.800 0M1 2q1.400-1.400 2.800 0M5-2q1-1 2 0M-3 4h.1M3-1h.1"/>`,
};
type Motif = keyof typeof MOTIFS | "sprig";
/** Cành lá nhỏ cho các phần không thuộc thành ngữ nào. */
const SPRIG = `<path d="M0 9V-4M0-4C-3-5-4-8-3-11 0-10 1-7 0-4ZM0 1C-4 2-8 0-9-4-5-5-1-3 0 1ZM0 1C4 2 8 0 9-4 5-5 1-3 0 1Z"/><circle class="f" cx="0" cy="10.5" r="1.4"/>`;

/** Giấy bọc hoạ tiết của bài, làm nền trang tranh phim và trang trích dẫn. */
function wallpaper(id: string, scale: number) {
  const at = (x: number, y: number, r: number, shape: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${shape}</g>`;
  return `<svg class="wallpaper" width="100%" height="100%"><defs><pattern id="${id}" width="64" height="64" patternUnits="userSpaceOnUse" patternTransform="scale(${scale})">${
    at(16, 16, -12, MOTIFS.cookie) + at(48, 16, 8, MOTIFS.apple) + at(16, 48, 6, MOTIFS.cheese) + at(48, 48, -18, MOTIFS.potato)
  }</pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`;
}

/** Hoa văn ngắt đoạn: hai dây cuốn ôm một hoạ tiết. */
function fleuron(motif: Motif = "sprig", cls = "") {
  const vine = `<path d="M14 0C24 0 26-7 33-7c5 0 6 6 2 7-3 .6-5-2-3-4M14 0c12 0 22 6 36 5 6-.5 9-3 14-5"/><path class="f" d="M44 3.800q4-5 9-3.500-3 5-9 3.500ZM25-3.500q0-5 4.500-6.500 1 5-4.500 6.500Z"/><circle class="f" cx="68" cy="-1" r="1.300"/>`;
  return `<svg class="fleuron ${cls}" viewBox="-72 -13 144 26" aria-hidden="true">${vine}<g transform="scale(-1 1)">${vine}</g><g transform="scale(.82)">${motif === "sprig" ? SPRIG : MOTIFS[motif]}</g></svg>`;
}

/** Khung trang: hai đường vàng và bốn góc dây cuốn. `gutter` là phía gáy, lùi vào thêm cho khỏi bị đóng sách nuốt. */
function frame(gutter: "left" | "right" | "none") {
  const W = 196.5, H = 241;
  const l = gutter === "left" ? 12.5 : 10, r = W - (gutter === "right" ? 12.5 : 10), t = 10, b = H - 10;
  const rect = (d: number, w: number) => `<rect x="${l + d}" y="${t + d}" width="${r - l - 2 * d}" height="${b - t - 2 * d}" stroke-width="${w}"/>`;
  const corner = `<path d="M0 13C0 6 6 0 13 0M1.500 11.500c0-5 3.500-8.500 8-8.500 3.500 0 4.500 3.500 2.500 5-1.700 1.200-3.800-.300-2.800-2M1.500 11.500c1-3 3-4.500 5-4 2 .600 1.600 3.300-.500 3.300"/><path class="f" d="M13 0q3.500-2 7.500 0-4 2-7.500 0ZM0 13q-2 3.500 0 7.500 2-4 0-7.500Z"/><circle class="f" cx="5" cy="5" r=".75"/>`;
  const at = (x: number, y: number, sx: number, sy: number) => `<g transform="translate(${x} ${y}) scale(${sx * 0.86} ${sy * 0.86})">${corner}</g>`;
  const i = 1.6;
  return `<svg class="frame" viewBox="0 0 ${W} ${H}" aria-hidden="true">${rect(0, 0.45)}${rect(i, 0.18)}${at(l + i, t + i, 1, 1)}${at(r - i, t + i, -1, 1)}${at(l + i, b - i, 1, -1)}${at(r - i, b - i, -1, -1)}</svg>`;
}

/** Bốn hoa thị mạ vàng ở bốn góc khung tranh phim. */
const rosette = `<circle r="9.5" class="disc"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path class="petal" transform="rotate(${a})" d="M0-2.200C2.400-3.800 2.200-6.800 0-8.200-2.200-6.800-2.400-3.800 0-2.200Z"/>`).join("")}<circle r="1.800" class="heart"/>`;
const CORNERS = `<svg class="corners" width="100%" height="100%" aria-hidden="true">${[["0", "0"], ["100%", "0"], ["0", "100%"], ["100%", "100%"]].map(([x, y]) => `<svg x="${x}" y="${y}" overflow="visible">${rosette}</svg>`).join("")}</svg>`;
/** Đầu dòng ví dụ: hoạ tiết của thành ngữ. */
const bullet = (motif: keyof typeof MOTIFS) => `<svg class="bullet" viewBox="-13 -13 26 26" aria-hidden="true">${MOTIFS[motif]}</svg>`;
const NUMERALS = ["I", "II", "III", "IV"];

/** Trang tranh: một bức vẽ đóng khung, có lề giấy và lời tranh. */
const plate = (art: string, caption: string, motif: Motif) =>
  `<figure class="plate"><div><img src="assets/art-${art}.webp" alt=""></div><figcaption>${caption}</figcaption>${fleuron(motif)}</figure>`;
const headpiece = (src: string, cls = "") => `<img class="headpiece ${cls}" src="assets/${src}" alt="">`;

type Page = {
  cls?: string;
  art?: string;
  body?: string;
  /** Tên trang ghi lên data-title: mục lục trỏ theo tên này. */
  title?: string;
  /** Đầu trang chạy; trang tranh và bìa không có. */
  head?: string;
  folio?: false;
  /** Khung hoa văn; bìa lót, trang tranh phim thì không. */
  frame?: false;
  accent?: string;
};

function cover(book: Book, has: Has): Page {
  return {
    cls: "teal cover",
    folio: false,
    art: `<div class="cover-title"><h1>English Idioms</h1><p>Four phrases, four films, and the stories behind them</p></div>
      <div class="cover-window"><img src="assets/${has("ensemble") ? "art-ensemble" : "1"}.webp" alt=""></div>
      <div class="cover-foot">${fleuron("sprig")}<p>${esc(book.lesson.title.split(/\s+[·—]\s+/).pop()!)}</p><span>Limio, sample edition</span></div>`,
  };
}

function titlePage(): Page {
  return {
    cls: "title-page",
    folio: false,
    body: `<h1>English Idioms</h1><p class="sub">Learn them with Rosie’s family</p>${fleuron("sprig")}
      ${headpiece("art-openbook.webp", "grand")}
      <p class="what">A sample: the opening chapter and Lesson 1</p><p class="who">Limio</p>`,
  };
}

function frontisPage(has: Has): Page {
  if (has("frontis")) return { folio: false, frame: false, art: plate("frontis", "Grandpa Arthur reads to Rosie under the old apple tree.", "apple") };
  return { folio: false, cls: "frontis", art: `<figure class="oval"><img src="assets/2.webp" alt=""></figure><p class="oval-caption">A grandfather, a child, and the apple of his eye.</p>${fleuron("apple")}` };
}

function storyOpener(idiom: Idiom, n: number, has: Has): Page {
  const { accent, art, caption, quote, cite, motif } = CHAPTERS[n]!;
  if (has(art)) return { cls: "story-plate", folio: false, frame: false, accent, art: plate(art, caption, motif) };
  return {
    cls: "story-plate quote-plate",
    folio: false,
    accent,
    // chưa có tranh riêng thì để huy hiệu lớn: tranh mực của thành ngữ đã nằm ở trang cách dùng ngay trước đó (thầy, 05/12)
    art: `${wallpaper(`quote${n}`, 1.7)}<div class="roundel">${bullet(motif)}</div>
      <blockquote class="pull"><p>${quote}</p><cite>${cite}</cite></blockquote>${fleuron(motif)}<p class="quote-word">${idiom.name}</p>`,
  };
}

/** Trang ghi chú xuất bản, mặt sau trang tên sách. */
function imprintPage(): Page {
  return {
    cls: "imprint",
    folio: false,
    body: `<div class="ex-libris"><p>This book belongs to</p><i></i></div>${fleuron("apple")}
      <div class="notes"><p><em>English Idioms: Learn them with Rosie’s family.</em><br>A sample edition, December 2026.<br>Published by Limio, limio.vn.</p>
      <p>The films and drawings in this book were made with AI image and video tools and chosen by Limio. The sources for each story are listed on page 34.</p>
      <p>Set in Libre Caslon and Source Sans.</p></div>`,
  };
}

function contentsPage(book: Book): Page {
  const contents: [string, number, boolean?][] = [
    ["Who this course is for", 7],
    ["Meet Rosie’s family", 8],
    ["How to study a lesson", 10],
    ["Using idioms well", 11],
    ["Lesson 1: Food words that describe people", 12],
    ...book.lesson.idioms.map((i, n): [string, number, boolean] => [i.name, 14 + 4 * n, true]),
    ["Quick review", 30],
    ["Practice", 31],
    ["Your sentences", 33],
    ["Where the stories come from", 34],
  ];
  return {
    cls: "contents-page",
    body: `<h2>Contents</h2>${fleuron("sprig")}
      <ol class="contents">${contents.map(([t, p, sub]) => `<li class="${sub ? "sub" : t.startsWith("Lesson") ? "lesson" : ""}"><span>${esc(t)}</span><i></i><b>${p}</b></li>`).join("")}</ol>
      <div class="medallions">${[1, 2, 3, 4].map((n) => `<img src="assets/${n}.webp" alt="">`).join("")}</div>`,
  };
}

function guidePage(qr: Qr): Page {
  return {
    cls: "guide",
    head: "English Idioms",
    body: `<h2>This book talks to your phone</h2>${fleuron("sprig")}
      <p class="centred"><span class="for-print">Point your phone camera at a square code. It opens the matching film or exercise on limio.vn. The first time, you will be asked to sign in.</span><span class="for-screen">Tap a square button and the matching film or exercise opens. Lessons on limio.vn ask you to sign in the first time.</span></p>
      <div class="seal">${qrBlock(qr, "ei", "The whole course", "Every lesson, film and quiz online.", "", "tall")}</div>
      <ol class="steps"><li><strong>Look at the page</strong> and guess what the picture is saying.</li><li><strong><span class="for-print">Scan the code</span><span class="for-screen">Tap the button</span></strong> to watch Rosie’s family act it out.</li><li><strong>Say it yourself,</strong> then <span class="for-print">write your own sentence on the ruled lines</span><span class="for-screen">type your own sentence on the lines</span>.</li></ol>`,
  };
}

function whoPage({ intro }: Book): Page {
  return {
    cls: "dense who",
    head: "Before you begin",
    title: "Who this course is for",
    body: `${headpiece("art-lantern.webp", "low")}<h2>Who this course is for</h2><p>${intro.who.lead}</p>
      ${box(intro.who.remember.label, intro.who.remember.html.replace(/<strong>(.*?)<\/strong>/, "<p><strong>$1</strong></p>"))}
      <h2>What an idiom is, and why it’s hard</h2><p>${intro.examples.lead}</p>
      ${table(intro.examples)}
      ${box(intro.examples.trap.label, intro.examples.trap.html, "warm")}`,
  };
}

function faces(book: Book, from: number) {
  return `<div class="faces">${book.intro.people
    .slice(from, from + 4)
    .map(
      (p, i) =>
        `<figure><div class="arch"><img src="assets/${FACES[from + i]}.jpg" alt=""></div><figcaption><strong>${esc(p.name)}</strong><em>${esc(p.age)}</em><span>${esc(p.about)}</span></figcaption></figure>`,
    )
    .join("")}</div>`;
}

function familyPages(book: Book): Page[] {
  const lead = book.intro.family.replace(/\s*Eight faces you meet in Lesson 1:?/, "");
  const cut = lead.indexOf(". ") + 1;
  return [
    { cls: "family", head: "English Idioms", title: "Meet Rosie’s family", body: `<h2>Meet Rosie’s family</h2><p class="intro-line">${lead.slice(0, cut)}</p>${faces(book, 0)}` },
    { cls: "family", head: "Rosie’s family", body: `<p class="intro-line lower">${lead.slice(cut).trim()}</p>${faces(book, 4)}` },
  ];
}

function studyPage({ intro }: Book, qr: Qr): Page {
  return {
    cls: "study",
    head: "Before you begin",
    title: "How to study a lesson",
    body: `${headpiece("art-watch.webp", "low")}<h2>How to study a lesson</h2><p class="lede">About twenty minutes, in this order.</p>
      <ol class="steps">${intro.study.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
      <blockquote>${intro.study.rule.html.replace(/<strong>(.*?)<\/strong>\s*/, "<cite>$1</cite>")}</blockquote>
      ${qrBlock(qr, "ei0", "This chapter online", "Read it again on limio.vn, with Rosie’s family.", "", "foot")}`,
  };
}

function usingPage({ intro }: Book): Page {
  return {
    cls: "using",
    head: "Before you begin",
    title: "Using idioms well",
    body: `${headpiece("art-road.webp", "low")}<h2>Using idioms well</h2><ul class="advice">${intro.using.items.map((s) => `<li>${s}</li>`).join("")}</ul>
      <h2>The road ahead</h2>${table(intro.road)}<p>${intro.road.after}</p>
      <div class="fine">${intro.using.sources.html.replace(/<strong>(.*?)<\/strong>\s*/, "<strong>$1.</strong> ")}</div>`,
  };
}

function openerPage({ lesson }: Book): Page {
  return {
    cls: "teal opener",
    folio: false,
    title: "Food words that describe people",
    art: `<div class="opener-head"><p>Lesson 1</p><h1>Food words that describe people</h1></div>
      <div class="opener-grid">${[1, 2, 3, 4].map((n) => `<div class="arch"><img src="assets/${n}.webp" alt=""></div>`).join("")}</div>
      <div class="opener-facts"><span>20 minutes</span><span>${lesson.idioms.length} idioms</span><span>13 questions</span></div>`,
  };
}

function guessPage({ lesson }: Book, qr: Qr): Page {
  const rows = lesson.idioms
    .map((idiom, i) => `<div class="match-row"><strong>${idiom.name}</strong><i></i><i></i><span><b>${LETTERS[i]}</b>${esc(lesson.guess.choices[i]!.meaning)}</span></div>`)
    .join("");
  return {
    cls: "guess",
    head: "Lesson 1",
    body: `<h2>Guess first</h2><p>Four phrases that use food to talk about people. Before any explanation, draw a line from each phrase to the meaning you think fits. A wrong guess is fine.</p>
      <div class="match">${rows}</div>
      <p class="small">${lesson.guess.after}</p>
      <h3>After this lesson you can</h3><ul class="goals">${lesson.objectives.items.map((s) => `<li>${s}</li>`).join("")}</ul>
      ${qrBlock(qr, "ei1", "Watch the intro film", "Four pictures, four phrases, no answers yet.", `data-video="intro"`, "foot")}`,
  };
}

function idiomPages(idiom: Idiom, n: number, qr: Qr, has: Has): Page[] {
  const still = STILLS[n]!;
  const film = FILMS[n]!;
  const { accent, motif } = CHAPTERS[n]!;
  const head = idiom.name;
  return [
    {
      cls: "spread-art",
      folio: false,
      frame: false,
      title: esc(idiom.name),
      accent,
      // thầy 05/12: phần thiết kế ở trên, phim ở giữa trang, bỏ tranh nghĩa; bản in đặt mã QR của phim ngay dưới, bản điện tử bấm vào khung phim
      art: `${wallpaper(`wall${n}`, 1.35)}<div class="crest"><span class="medal">${bullet(motif)}</span><p class="numeral">${NUMERALS[n]}</p><h1 class="${idiom.name.length > 16 ? "long" : ""}">${idiom.name}</h1><p>${esc(idiom.definition)}</p></div>
        <figure class="still mid" data-video="${film}" data-view="${VIEWS[n]}"><img src="assets/${still}.jpg" alt="">${CORNERS}<figcaption>Watch the story</figcaption></figure>
        <div class="motto">${fleuron(motif)}<!--print--><div class="film-qr">${qrBlock(qr, FILM_CODES[n]!, "Watch the film", "Scan, then say it with Rosie’s family.", `data-video="${film}"`)}</div><!--/print--><p class="for-screen">Tap the picture to watch the story</p></div>`,
    },
    {
      cls: "idiom-text",
      head,
      accent,
      body: `${headpiece(`ink-${n + 1}.webp`)}
        <p class="register">${esc(joined(idiom.register))}</p>
        <ul class="examples">${idiom.examples.map((e) => `<li>${bullet(motif)}${markIdiom(e, idiom.name)}</li>`).join("")}</ul>
        ${box(idiom.tip.label, idiom.tip.html)}
        <div class="own"><p>Your own sentence with it</p><div data-write="${LESSON}.o${n + 1}"></div></div>`,
    },
    storyOpener(idiom, n, has),
    {
      cls: `story-text${idiom.origin.paragraphs.join("").length > 560 ? " long-story" : ""}`,
      head,
      accent,
      body: `<div class="story"><h3>The story behind it</h3><p class="story-title">${esc(idiom.origin.title.replace(/^Origin:\s*/i, "").replace(/^./, (c) => c.toUpperCase()))}</p>${fleuron(motif)}${idiom.origin.paragraphs.map((p) => `<p>${p}</p>`).join("")}</div>
        <p class="fine story-sources">Sources: ${idiom.origin.sources.map((s) => esc(s.label)).join("; ")}. Links on page 34.</p>
        ${headpiece(`art-tail${motif}.webp`, "end-piece")}`,
    },
  ];
}

function reviewPage({ lesson }: Book): Page {
  return {
    cls: "review-page",
    head: "Lesson 1",
    title: "Quick review",
    body: `${headpiece("art-basket.webp", "low")}<h2>Quick review</h2>${table(lesson.review, "review")}
      <h2>Say it, write it</h2>${box(lesson.sayIt.challenge.label, lesson.sayIt.challenge.html, "warm")}
      <div class="own"><div data-write="${LESSON}.r1"></div></div>
      <p class="sample"><span>When you have written yours, compare:</span> <em>${lesson.sayIt.sample}</em></p>`,
  };
}

function situationsPage({ lesson, quiz }: Book): Page {
  return {
    head: "Lesson 1",
    title: "Practice",
    body: `<h2>Practice</h2>${fleuron("sprig")}<p class="bank">${lesson.idioms.map((i) => `<span>${i.name}</span>`).join("")}</p>
      <h3>Which idiom fits best?</h3>
      <ol class="situations">${quiz.situations.map((s, i) => `<li><p>${esc(s.text)}</p>${ruled(1, `q${i + 1}`)}</li>`).join("")}</ol>
      ${headpiece("art-taildog.webp", "end-piece")}`,
  };
}

function picturePage({ lesson, quiz }: Book, qr: Qr): Page {
  const s = quiz.situations.length;
  const p = quiz.pictures.length;
  const names = (list: { answer: number }[], start: number) => list.map((x, i) => `${start + i} ${lesson.idioms[x.answer]!.name}`).join("; ");
  const guess = lesson.idioms.map((i, n) => `${i.name}: ${LETTERS[lesson.guess.choices.findIndex((c) => c.idiom === n)]}`).join("; ");
  return {
    cls: "dense",
    head: "Lesson 1",
    body: `<h3>Name the picture</h3>
      <ol class="pictures" start="${s + 1}">${quiz.pictures.map((x, i) => `<li><img src="assets/${x.answer + 1}.webp" alt=""><b>${s + 1 + i}</b>${ruled(1, `p${i + 1}`)}</li>`).join("")}</ol>
      <h3>Complete the idiom with one word</h3>
      <ol class="fills" start="${s + p + 1}">${quiz.fills.map((f, i) => `<li><b>${s + p + 1 + i}</b>${esc(f.stem).replace("____", `<u data-write="${LESSON}.f${i + 1}"></u>`)}</li>`).join("")}</ol>
      <div class="answers"><p><b>Guess first (page 13).</b> ${guess}.</p><p><b>Answers.</b> ${names(quiz.situations, 1)}; ${names(quiz.pictures, s + 1)}; ${quiz.fills.map((f, i) => `${s + p + 1 + i} ${f.answer}`).join("; ")}.</p></div>
      ${qrBlock(qr, "ei1q", "Take the quiz online", "13 questions, with answers and explanations straight away.", `data-quiz="1"`, "foot")}`,
  };
}

function sentencesPage({ lesson }: Book): Page {
  return {
    cls: "own-page",
    head: "Lesson 1",
    title: "Your sentences",
    body: `${headpiece("art-inkwell.webp", "low")}<h2>Your sentences</h2><p class="lede">One true sentence about your own life for each idiom.</p>
      <ol class="writing">${lesson.idioms.map((i, n) => `<li><h3><b>${NUMERALS[n]}</b>${i.name}</h3>${ruled(3, `s${n + 1}`)}</li>`).join("")}</ol>`,
  };
}

function sourcesPage({ lesson }: Book, qr: Qr): Page {
  const source = (s: { label: string; url: string }) =>
    `<a class="source" href="${esc(s.url)}" target="_blank" rel="noopener" data-link="${esc(s.url)}"><span class="qr-code">${qr(s.url)}<span class="qr-play">${OPEN_ICON}<b>Open</b></span></span><span class="source-text"><b>${esc(s.label)}</b><span>${esc(s.url)}</span></span></a>`;
  return {
    cls: "dense",
    head: "Lesson 1",
    title: "Where the stories come from",
    body: `${headpiece("art-magnifier.webp", "low")}<h2>Where the stories come from</h2>
      <div class="sources">${lesson.idioms.map((i) => `<div><h3>${i.name}</h3>${i.origin.sources.map(source).join("")}</div>`).join("")}</div>${fleuron("sprig", "closing")}`,
  };
}

function colophonPage(): Page {
  return {
    cls: "colophon-page",
    folio: false,
    body: `${headpiece("art-slumber.webp")}${fleuron("cookie")}<p class="end">The end of the sample</p>
      <p>The whole course continues online at limio.vn.</p>`,
  };
}

function backCover(qr: Qr): Page {
  return {
    cls: "teal back",
    folio: false,
    art: `<div class="back-text"><h2>Some phrases mean more than their words.</h2>${fleuron("sprig")}
      <p>A cookie that is clever. A cheese that runs the company. Guess what each idiom means, watch Rosie’s family act it out, read where it came from, then use it yourself.</p></div>
      <div class="back-faces">${["rosie", "arthur", "biscuit"].map((f) => `<div class="arch"><img src="assets/${f}.jpg" alt=""></div>`).join("")}</div>
      ${qrBlock(qr, "ei", "Learn with us on Limio", "limio.vn", "", "back-qr")}`,
  };
}

function pagesOf(book: Book, qr: Qr, has: Has): Page[] {
  return [
    cover(book, has),
    frontisPage(has),
    titlePage(),
    imprintPage(),
    contentsPage(book),
    guidePage(qr),
    whoPage(book),
    ...familyPages(book),
    studyPage(book, qr),
    usingPage(book),
    openerPage(book),
    guessPage(book, qr),
    ...book.lesson.idioms.flatMap((idiom, n) => idiomPages(idiom, n, qr, has)),
    reviewPage(book),
    situationsPage(book),
    picturePage(book, qr),
    sentencesPage(book),
    sourcesPage(book, qr),
    colophonPage(),
    backCover(qr),
  ];
}

/**
 * Bản đọc chữ lớn của từng trang (sách lật trên điện thoại): cùng nội dung, bỏ những thứ chỉ có nghĩa trên giấy
 * (hoa văn, mã QR, địa chỉ để gõ tay, dòng kẻ viết). Chỗ có data-video / data-quiz giữ nguyên để sách lật gắn nút.
 */
export function readingPages(book: Book, qr: Qr, has: Has = () => false): string[] {
  return pagesOf(book, qr, has).map((page) => {
    const content = `${page.art ?? ""}${page.body ?? ""}`
      .replace(/<!--print-->[\s\S]*?<!--\/print-->/g, "")
      .replace(/<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<span class="for-print">[^<]*<\/span>/g, "")
      .replace(/<(div|span) class="qr-code">(?:<span class="qr-play"><b>\w+<\/b><\/span>)?<\/\1>|<span class="qr-url">[^<]*<\/span>/g, "")
      .replace(/(<div class="ruled" data-write="[^"]+">)(?:<i><\/i>)+/g, "$1")
      .replace(/<div class="answers">([\s\S]*?)<\/div>/, '<details class="answers"><summary>Show the answers</summary>$1</details>');
    const accent = page.accent ? ` style="--accent:${page.accent}"` : "";
    return typesetHtml(`<article class="${page.cls ?? ""}"${accent}>${content}</article>`);
  });
}

export function renderBook(book: Book, qr: Qr, has: Has = () => false): string {
  const pages = pagesOf(book, qr, has);
  const sections = pages.map((page, i) => {
    const n = i + 1;
    const side = n % 2 ? "right" : "left";
    const cover = n === 1 || n === pages.length;
    const border = page.frame === false ? "" : frame(cover ? "none" : side === "right" ? "left" : "right");
    // trang chẵn mang tên sách, trang lẻ mang tên phần
    const head = page.head ? `<header class="runhead">${side === "left" ? "English Idioms" : page.head}</header>` : "";
    const folio = page.folio === false ? "" : `<footer class="folio">${n}</footer>`;
    const attrs = `${page.title ? ` data-title="${page.title}"` : ""}${page.accent ? ` style="--accent:${page.accent}"` : ""}`;
    return `<section class="page ${side} ${page.cls ?? ""}" data-page="${n}"${attrs}>${page.art ?? ""}${border}${head}${page.body ? `<div class="body">${page.body}</div>` : ""}${folio}</section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>English Idioms, sample edition</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=block" rel="stylesheet">
<link rel="stylesheet" href="book.css"></head><body>
${typesetHtml(sections.join("\n"))}
</body></html>`;
}
