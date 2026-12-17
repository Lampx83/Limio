/**
 * Dàn trang sách (bài mở đầu + một bài sáu thành ngữ): khổ 190,5 × 235 mm, tràn lề 3 mm. Chữ lấy từ readBook();
 * ở đây chỉ có chữ của riêng cuốn sách (hướng dẫn quét mã, mục lục, bìa, lời tranh) và kiểu chương của từng thành ngữ. Cùng một HTML dùng cho bản PDF
 * đi in và cho ảnh trang của sách lật: phần tử mang data-video / data-quiz trở thành vùng bấm được.
 * Tranh: assets/art-*.webp vẽ riêng cho sách (art.py, chỉnh giấy bằng art_prep.py); hoa văn khung vẽ bằng SVG ở đây.
 */
import type { Book, Idiom, Table, Volume } from "./content";
import LOOKUPS from "./lookups.json";
import { smartText, typesetHtml } from "./typeset";

export type Qr = (code: string) => string;

const FACES = ["rosie", "arthur", "claire", "ben", "leo", "pike", "oscar", "alfie", "june", "joe", "biscuit", "marmalade"];
/**
 * Mỗi thành ngữ một màu chương và một hoạ tiết. Có chuyện nguồn gốc thì trang đứng trước câu chuyện là trang trích dẫn,
 * câu trích chép nguyên văn từ chính câu chuyện.
 */
/** `lookup`: trang từ điển đọc thêm (đã mở thử) cho thành ngữ chưa có chuyện nguồn gốc. */
type Link = { label: string; url: string };
/** `plate`: tranh nguyên trang vẽ riêng đứng trước câu chuyện, thay cho trang trích dẫn. */
type Chapter = { accent: string; motif: MotifName; quote?: string; cite?: string; lookup?: Link; plate?: { art: string; caption: string } };
const CHAPTERS: Record<string, Chapter> = {
  "couch potato": { accent: "#7a5a12", motif: "teacup", plate: { art: "parade", caption: "A spoof parade rolls by, and the couch potatoes ride along." } },
  "make an appearance": { accent: "#93292f", motif: "curtain", lookup: { label: "Wiktionary: make an appearance", url: "https://en.wiktionary.org/wiki/make_an_appearance" } },
  "spread like wildfire": { accent: "#9c440e", motif: "flame", quote: "Whose words like wildfire burnt the shining glory", cite: "William Shakespeare, The Rape of Lucrece, as quoted by World Wide Words" },
  "keep one's ears open": { accent: "#34436f", motif: "ear", lookup: { label: "Wiktionary: keep one’s ears open", url: "https://en.wiktionary.org/wiki/keep_one%27s_ears_open" } },
  "lend an ear": { accent: "#8e3a62", motif: "heart", quote: "Friends, Romans, Countrymen, lend me your ears", cite: "Mark Antony in Shakespeare’s Julius Caesar, as quoted by Wiktionary" },
  "beat around the bush": { accent: "#3f6b3a", motif: "bush", quote: "Some bete the bussh and some the byrdes take.", cite: "Generydes, a poem of about 1440, as quoted by The Phrase Finder" },
  "spill the tea": { accent: "#86640b", motif: "teacup", quote: "the exact origins of tea as gossip are murky", cite: "Dave Wilton, Wordorigins.org, 2026" },
};
/**
 * Tranh nguyên trang đứng trước câu chuyện «Did you know?» / «Behind the words» của Book 1, vẽ đúng chính câu chuyện đó
 * (thầy 09/12/2026: «ảnh cần phù hợp nhé, đang để nhiều ảnh ko liên quan lắm»; duyệt mẫu Lesson 1 cùng ngày). Tệp là assets/art-og-<khoá>.webp,
 * sinh trên máy 232 (~/idiom-film/out/nguon-goc). Chưa có tệp thì trang này vẫn dùng tranh trang trí như cũ (has() quyết định).
 */
const STORY_PLATES: Record<string, { art: string; caption: string }> = {
  "practice makes perfect": { art: "og-practice", caption: "John Adams writes in his diary by candlelight, around 1761." },
  "lend a hand": { art: "og-lend", caption: "A young farmer lends an old woman a hand up onto his cart." },
  "take it easy": { art: "og-easy", caption: "An evening on the porch, slow and calm." },
  "a piece of cake": { art: "og-cake", caption: "Pilots share cake on an English airfield in the 1940s." },
  "get a move on": { art: "og-move", caption: "A cart driver gets his horse moving down a busy street." },
  "easier said than done": { art: "og-easier", caption: "A schoolroom in the late 1400s, where pupils learned the old saying." },
  "hit the nail on the head": { art: "og-nail", caption: "Margery Kempe tells her life story to a scribe, around 1438." },
  "get the picture": { art: "og-picture", caption: "The last pieces go in, and the picture makes sense." },
  "don't judge a book by its cover": { art: "og-book", caption: "A Boston newspaper office in 1849." },
  "miss the point": { art: "og-point", caption: "An arrow flies past its mark." },
  "learn by heart": { art: "og-heart", caption: "Aristotle believed the heart was the home of memory." },
  "love at first sight": { art: "og-sight", caption: "Hero and Leander see each other for the first time." },
  "break the ice": { art: "og-ice", caption: "Sailors break the ice so the first boat can get through." },
  "break someone's heart": { art: "og-heartbreak", caption: "A heartbroken hero on Shakespeare’s stage." },
  "long time no see": { art: "og-longtime", caption: "Two old friends meet again on an American street in the 1890s." },
  "fall in love": { art: "og-fall", caption: "Love can come as suddenly as sleep." },
  "none of someone's business": { art: "og-business", caption: "Busy bees, and a neighbor peeking where he should not." },
  "don't get your hopes up": { art: "og-hopes", caption: "What goes up can come down." },
  "wait and see": { art: "og-wait", caption: "Prime Minister Asquith in Parliament, 1910." },
  "sleep on it": { art: "og-sleep", caption: "King Henry VIII sleeps on the matter, 1519." },
  "cross that bridge when one comes to it": { art: "og-bridge", caption: "A traveler reaches the bridge at last, and only then thinks about crossing it." },
  "go with the flow": { art: "og-flow", caption: "Let the river carry you." },
  "make up one's mind": { art: "og-mind", caption: "Putting your thoughts together to decide." },
  "scared to death": { art: "og-scared", caption: "A fright on a London street in the 1840s." },
  "green with envy": { art: "og-green", caption: "Shakespeare’s green-eyed monster." },
  "peace of mind": { art: "og-peace", caption: "A calm mind with no worries." },
  "the last straw": { art: "og-straw", caption: "One more straw, and the camel’s back breaks." },
  "don't cry over spilled milk": { art: "og-milk", caption: "No weeping for shed milk." },
  "lose one's temper": { art: "og-temper", caption: "In old medicine, a good temper was a good balance." },
};
const ACCENTS = ["#93292f", "#9c440e", "#34436f", "#8e3a62", "#3f6b3a", "#86640b"];
const CYCLE: MotifName[] = ["curtain", "flame", "ear", "heart", "bush", "teacup"];
/** Thành ngữ chưa khai kiểu riêng thì lấy màu và hoạ tiết theo thứ tự của nó trong bài. */
export const chapterOf = (name: string, n = 0): Chapter => CHAPTERS[name] ?? { accent: ACCENTS[n % 6]!, motif: CYCLE[n % 6]! };
const lookupOf = (name: string): Link | undefined => CHAPTERS[name]?.lookup ?? (LOOKUPS as Record<string, Link>)[name];
/** Tranh nhỏ của sách (art_prep.py), chia đều cho các trang để trong một bài không lặp. */
const SPOTS = ["openbook", "lantern", "watch", "road", "inkwell", "slumber", "taildog", "tailapple", "tailcheese", "tailcookie", "tailpotato", "basket", "magnifier"];
export const spot = (i: number) => `art-${SPOTS[i % SPOTS.length]}.webp`;
/** Tranh vẽ riêng nào đã có trong thư mục ảnh. */
export type Has = (art: string) => boolean;
/** Số biến thể tối đa của mỗi tranh nhỏ: art-<tên>-v1…v24.webp (art_pool.py chọn riêng cho từng Book từ tranh của các bài khác, art_prep.py làm trắng giấy).
 * 24 vì chỗ dùng nhiều nhất (đầu trang mở bài, lantern) xuất hiện khoảng 19 lần trong một Book: 25 tranh thì không trang nào lặp. */
export const ART_VARIANTS = 24;
const SMALL_ART = new RegExp(`(<img class="(?:headpiece[^"]*|filler|corner)" src="assets/)art-(${SPOTS.join("|")})\\.webp"`, "g");

/**
 * Thầy 16/12/2026: «Các ảnh dùng chung cho sách cũng cần thật phong phú hơn nhé. Đừng dùng đi dùng lại vài ảnh».
 * Mỗi lần một tranh nhỏ (đầu trang, tranh lấp chỗ trống, tranh góc) xuất hiện, đổi sang bản gốc hoặc biến thể kế tiếp của nó
 * mà thư mục ảnh có; hết thì quay vòng. `offset` (số Book) đổi chỗ bắt đầu để Book nào cũng mở đầu bằng tranh khác.
 * Tranh tràn trang (class pic) và ảnh khác không đụng tới. Chưa có biến thể nào thì trang giữ nguyên.
 */
export function varyArt(pages: Page[], has: Has, offset = 0): Page[] {
  const options = new Map<string, string[]>();
  const uses = new Map<string, number>();
  const pick = (name: string) => {
    if (!options.has(name)) {
      const variants = Array.from({ length: ART_VARIANTS }, (_, k) => `${name}-v${k + 1}`).filter((v) => has(v));
      options.set(name, [name, ...variants]);
    }
    const list = options.get(name)!;
    const n = uses.get(name) ?? 0;
    uses.set(name, n + 1);
    return list[(offset + n) % list.length]!;
  };
  const vary = (html?: string) => html?.replace(SMALL_ART, (_, lead: string, name: string) => `${lead}art-${pick(name)}.webp"`);
  return pages.map((page) => ({ ...page, art: vary(page.art), body: vary(page.body) }));
}
const LETTERS = "ABCDEF";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const joined = (s: string) => s.replace(/\s+·\s+/g, ", ");

/** Dạng bất quy tắc của những động từ có trong thành ngữ của sách. */
const IRREGULAR: Record<string, string> = {
  make: "made", spread: "spread", keep: "kept", lend: "lent", beat: "beaten", spill: "spilt", lose: "lost", break: "broke|broken", fall: "fell|fallen",
  come: "came", get: "got|gotten", take: "took|taken", hit: "hit", go: "went|gone|goes", cry: "cries|cried", sleep: "slept", learn: "learnt", see: "saw|seen",
};
function formsOf(word: string): string {
  const stem = word.endsWith("e") ? word.slice(0, -1) : word;
  const regular = [word, `${word}s`, `${word}es`, `${word}ed`, `${word}d`, `${stem}ing`, `${word}${word.slice(-1)}ing`, `${word}${word.slice(-1)}ed`];
  return [...(IRREGULAR[word]?.split("|") ?? []), ...regular].sort((a, b) => b.length - a.length).join("|");
}
const OWNER = "(?:my|your|his|her|its|our|their|one's|someone's|somebody's|\\w+'s)";
/**
 * Tô đậm thành ngữ trong câu: nhận đại từ thay cho one's / someone's, động từ đã chia, tân ngữ chen sau động từ
 * (learned the poem by heart), «you can't judge…» cho «don't judge…» và dạng số nhiều.
 */
export function markIdiom(sentence: string, name: string): string {
  const all = name.split(" ");
  const negated = all[0] === "don't";
  const rest = negated ? all.slice(1) : all;
  const words = rest.map((w, i) => {
    if (w === "one") return "(?:one|I|you|we|they|he|she|it)";
    if (rest[i - 1] === "one" && w.endsWith("s")) return `(?:${formsOf(w.slice(0, -1))})`;
    if (w === "one's" || w === "someone's" || w === "your") return OWNER;
    if (w === "it" && i === rest.length - 1) return "(?:it|(?:this|that|the)\\s+\\w+)";
    return `(?:${formsOf(w)})`;
  });
  const pattern = (gap: string) =>
    new RegExp(`\\b${negated ? "(?:(?:don't|do not)\\s+)?" : ""}${words[0]}${gap}${words.length > 1 ? `\\s+${words.slice(1).join("\\s+")}` : ""}(?:es|s)?\\b`, "gi");
  const tight = pattern("(?:\\s+(?:me|you|him|her|us|them))?");
  return sentence.replace(tight.test(sentence) ? new RegExp(tight.source, "gi") : pattern("(?:\\s+[\\w']+){0,4}?"), "<mark>$&</mark>");
}

/** Dấu AR: chữ «AR» trong bốn góc khung quét (thầy chọn 07/12/2026: nhìn là biết có AR, không phải đoán icon). Dùng ở góc tranh và trang giới thiệu AR. */
// thầy 09/12/2026: «Icon ar thiết kế đơn giản hơn, 1 màu, nhỏ hơn chút và gắn vào ảnh» — bốn góc ngắm và chữ AR, một màu (currentColor)
export const AR_MARK = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><text x="12" y="15.8" text-anchor="middle" fill="currentColor" stroke="none" font-size="10.5" font-weight="700">AR</text></svg>`;
const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l13-7.500z"/></svg>`;
const OPEN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h11v11h-2.600V9.400L6.800 19 5 17.200 14.600 7.600H8z"/></svg>`;

/** Một chỗ, hai bản (thầy, 05/12): bản in là mã QR; bản đọc online thay bằng nút vuông cùng cỡ để bấm ngay trên trang.
 * Riêng ô mở đường dẫn (lớp `scan`) giữ mã QR cả ở bản online, nút Open nằm bên dưới. */
export function qrBlock(qr: Qr, code: string, title: string, line: string, hot: string, extra = "") {
  const [label, icon] = hot.startsWith("data-quiz") ? ["Quiz", PLAY_ICON] : hot ? ["Play", PLAY_ICON] : ["Open", OPEN_ICON];
  const target = hot || `data-link="https://limio.vn/q/${code}"`;
  return `<div class="qr ${extra}${hot ? "" : " scan"}" ${target}><div class="qr-code">${qr(code)}<span class="qr-play">${icon}<b>${label}</b></span></div><div class="qr-text"><strong>${title}</strong><span>${line}</span><span class="qr-url">limio.vn/q/${code}</span></div></div>`;
}

function table(t: Table, cls = "") {
  return `<table class="${cls}"><thead><tr>${t.head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${t.rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

export const box = (label: string, inner: string, cls = "") => `<aside class="box ${cls}"><h4>${label}</h4><div>${inner}</div></aside>`;

/** Sáu hoạ tiết nét của bài (màn sân khấu, ngọn lửa, cái tai, trái tim, bụi cây, tách trà), tâm ở gốc toạ độ, cỡ chừng 22 × 22. */
const MOTIFS = {
  curtain: `<path d="M-11-9.500H11M-10-9.500C-10-1-9 4-11 9.500-5 8.500-3 3-3-9.500M10-9.500C10-1 9 4 11 9.500 5 8.500 3 3 3-9.500M-7-9.500q.5 8-1.500 14M7-9.500q-.5 8 1.500 14"/><path class="f" d="M0-2.500l1.100 2.500 2.700.3-2 1.900.5 2.700L0 3.600-2.300 4.900-1.800 2.200-3.800.3-1.100 0Z"/>`,
  flame: `<path d="M0 10.500C-6 10.500-9 6.500-8 1.500-7-2.500-4-3.500-4-7.500-1-5.500-1-2.500 0-1.500 1-4.500 0-8 2-11 6-7 9-3 8 2.500 7 8 5 10.500 0 10.500Z"/><path class="f" d="M0 8.500C-3 8.500-4 6.500-3.500 4-3 2-1 1.500-1-.5 1 1 2.500 3 3.500 5.500 3 7.500 2 8.500 0 8.500Z"/>`,
  ear: `<path d="M-6 3C-7 1-8-1-8-3-8-8-4-11 .5-11 5-11 9-8 8.500-3 8 1 4.500 2 3.500 5 2.500 9 .5 11-2.500 10.500-4.500 10-5.500 8.500-5 7"/><path d="M-4-3C-4-6-2-8 1-7.500 4-7 5.500-5 4.500-3 3.500-1 1-1.500 1 1 1 3-.5 3.500-2 2.500"/><circle class="f" cx="-1" cy="-3.500" r="1.100"/>`,
  heart: `<path d="M0 9.500C-6 5.500-10.500 1.500-10.500-3-10.500-7-8-9-5.200-9-2.500-9-.5-7.500 0-5 .5-7.500 2.500-9 5.200-9 8-9 10.500-7 10.500-3 10.500 1.500 6 5.500 0 9.500Z"/><path class="f" d="M-7.500-3.500c0-2 1.500-3.500 3.500-3.500-1.700 1-2.700 2.200-3.500 3.500Z"/>`,
  bush: `<path d="M-9 6.500C-12 3-10-1-7-1-8-4-4-7-1-5 0-10 7-9 7-4 10-5 12 0 9.500 1.500 12 4 10 7 7 6.500M-11 9.500H11M0 9.500V0M0 4.500l-4-4M0 2l4-3.500"/><circle class="f" cx="-6" cy="3.500" r="1"/><circle class="f" cx="3.500" cy="-4" r="1"/><circle class="f" cx="6.500" cy="3" r="1"/>`,
  teacup: `<path d="M-9-1H6C6 5.500 3 8.500-1.500 8.500S-9 5.500-9-1ZM6 1C10 .5 11 2 10 4 9 6 6.500 6.500 4.500 6M-11 10.500H8"/><path d="M-5-4c-1.500-2 1.500-3.500 0-6M0-4c-1.500-2 1.500-3.500 0-6"/><circle class="f" cx="-1.500" cy="3" r="1.200"/>`,
};
type MotifName = keyof typeof MOTIFS;
type Motif = MotifName | "sprig";
/** Cành lá nhỏ cho các phần không thuộc thành ngữ nào. */
export const SPRIG = `<path d="M0 9V-4M0-4C-3-5-4-8-3-11 0-10 1-7 0-4ZM0 1C-4 2-8 0-9-4-5-5-1-3 0 1ZM0 1C4 2 8 0 9-4 5-5 1-3 0 1Z"/><circle class="f" cx="0" cy="10.5" r="1.4"/>`;

/** Giấy bọc hoạ tiết của bài, làm nền trang tranh phim và trang trích dẫn. */
export function wallpaper(id: string, scale: number) {
  const at = (x: number, y: number, r: number, shape: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${shape}</g>`;
  return `<svg class="wallpaper" width="100%" height="100%"><defs><pattern id="${id}" width="96" height="64" patternUnits="userSpaceOnUse" patternTransform="scale(${scale})">${
    at(16, 16, -12, MOTIFS.curtain) + at(48, 16, 8, MOTIFS.flame) + at(80, 16, -8, MOTIFS.ear) + at(16, 48, 6, MOTIFS.heart) + at(48, 48, -10, MOTIFS.bush) + at(80, 48, 12, MOTIFS.teacup)
  }</pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`;
}

/** Hoa văn ngắt đoạn: hai dây cuốn ôm một hoạ tiết. */
export function fleuron(motif: Motif = "sprig", cls = "") {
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
export const CORNERS = `<svg class="corners" width="100%" height="100%" aria-hidden="true">${[["0", "0"], ["100%", "0"], ["0", "100%"], ["100%", "100%"]].map(([x, y]) => `<svg x="${x}" y="${y}" overflow="visible">${rosette}</svg>`).join("")}</svg>`;
/** Đầu dòng ví dụ: hoạ tiết của thành ngữ. */
export const bullet = (motif: MotifName) => `<svg class="bullet" viewBox="-13 -13 26 26" aria-hidden="true">${MOTIFS[motif]}</svg>`;
const NUMERALS = ["I", "II", "III", "IV", "V", "VI"];

/** Trang tranh: một bức vẽ đóng khung, có lề giấy và lời tranh. */
export const plate = (art: string, caption: string, motif: Motif) =>
  `<figure class="plate"><div><img src="assets/art-${art}.webp" alt=""></div><figcaption>${caption}</figcaption>${fleuron(motif)}</figure>`;
export const headpiece = (src: string, cls = "") => `<img class="headpiece ${cls}" src="assets/${src}" alt="">`;

export type Page = {
  cls?: string;
  art?: string;
  body?: string;
  /** Tên trang ghi lên data-title: mục lục trỏ theo tên này. */
  title?: string;
  /** Tên khác để chỗ ⟨p:tên⟩ ở trang khác trỏ tới số trang này. */
  marks?: string[];
  /** Đầu trang chạy; trang tranh và bìa không có. */
  head?: string;
  folio?: false;
  /** Khung hoa văn; bìa lót, trang tranh phim thì không. */
  frame?: false;
  accent?: string;
  /** Màu của Lesson (toneOf): đè --accent, --teal, --deep cho mọi trang của Lesson đó, kể cả trang mở bài. */
  tone?: string;
};

/**
 * Mỗi Lesson một màu (thầy dặn 07/12/2026: trang mở bài màu nào thì cả Lesson dùng màu đó cho dễ phân biệt).
 * Năm sắc đậm khác hẳn nhau, chữ kem và viền vàng đọc rõ trên nền; Lesson thứ sáu trở đi quay vòng.
 */
export const LESSON_TONES = ["#a04a1c", "#284c80", "#9a3d6a", "#2f6a3f", "#5a3d85"] as const;
export const toneOf = (lessonNumber: number) => LESSON_TONES[(lessonNumber - 1) % LESSON_TONES.length]!;
const toneStyle = (page: Page) =>
  page.tone
    ? ` style="--accent:${page.tone};--teal:${page.tone};--deep:color-mix(in srgb, ${page.tone} 72%, #000)"`
    : page.accent
      ? ` style="--accent:${page.accent}"`
      : "";

/** Chỗ trỏ tới số trang: điền sau khi đã biết thứ tự trang. */
export const pageOf = (mark: string) => `⟨p:${mark}⟩`;
/** Mã của bài: 501 là Bài 1 của đề cương sáu thành ngữ; phim, mã QR và chữ người học gõ đều theo mã này. */
const codeOf = (book: Book) => book.code;
const filmOf = (book: Book, n: number) => `bai${codeOf(book)}${"abcdef"[n]}`;
export const linkOf = (book: Book, tail = "") => `ei${codeOf(book)}${tail}`;
export const keyOf = (book: Book, key: string) => `l${codeOf(book)}.${key}`;
const lessonName = (book: Book) => `Lesson ${book.number}`;
const pictures = (book: Book) => book.lesson.idioms.map((_, n) => n + 1);
export const pictureOf = (book: Book, n: number) => `assets/${book.pictures}${n}.webp`;
/** Dòng kẻ: bản in viết tay; bản điện tử, sách lật đặt ô gõ đúng vào chỗ có data-write (thầy, 05/12). */
export const ruled = (n: number, key: string) => `<div class="ruled" data-write="${key}">${"<i></i>".repeat(n)}</div>`;

function cover(book: Book): Page {
  return {
    cls: "teal cover",
    folio: false,
    art: `<div class="cover-title"><h1>English Idioms</h1><p>Phrases, films, and the stories behind them</p></div>
      <div class="cover-window"><img src="assets/2.webp" alt=""></div>
      <div class="cover-foot">${fleuron("sprig")}<p>${esc(book.topic)}</p><span>Limio, ${lessonName(book)}</span></div>`,
  };
}

function titlePage(book: Book): Page {
  return {
    cls: "title-page",
    folio: false,
    body: `<h1>English Idioms</h1><p class="sub">Learn them with Rosie’s family</p>${fleuron("sprig")}
      ${headpiece("art-openbook.webp", "grand")}
      <p class="what">The opening chapter and ${lessonName(book)}</p><p class="who">Limio</p>`,
  };
}

export function frontisPage(has: Has): Page {
  if (has("frontis")) return { folio: false, frame: false, art: plate("frontis", "Grandpa Arthur reads to Rosie under the old apple tree.", "sprig") };
  return { folio: false, cls: "frontis", art: `<figure class="oval"><img src="assets/4.webp" alt=""></figure><p class="oval-caption">Someone who listens, and someone with news to tell.</p>${fleuron("sprig")}` };
}

/** Tên trang chuyện theo loại: có lịch sử thì «Did you know?», chỉ giải thích chữ thì «Behind the words». */
const storyHeading = (idiom: Idiom) => (idiom.origin?.kind === "words" ? "Behind the words" : "Did you know?");

/** Tên tranh (art-<tên>.webp trong thư mục ảnh) của hộp có tranh trên bài web: lấy theo tên tệp trong kho, để gom ảnh chỉ việc tải về đúng tên đó. */
export const originArt = (origin: { image: string | null } | null | undefined): string | null => {
  const stem = origin?.image?.split("/").pop()?.replace(/\.[a-z0-9]+$/i, "");
  return stem ? `nguon-${stem}` : null;
};

/** Trang trước câu chuyện: huy hiệu lớn và một câu trích chép từ chính câu chuyện. */
function storyOpener(idiom: Idiom, n: number, has: Has, fallback: number): Page {
  const { accent, quote, cite, motif, plate: own } = chapterOf(idiom.name, n);
  const own2 = originArt(idiom.origin);
  if (own2 && has(own2)) return { folio: false, frame: false, accent, art: plate(own2, esc(idiom.origin!.title.replace(/^./, (c) => c.toUpperCase())), motif) };
  const drawn = own ?? STORY_PLATES[idiom.name.replace(/’/g, "'")];
  if (drawn && has(drawn.art)) return { folio: false, frame: false, accent, art: plate(drawn.art, drawn.caption, motif) };
  if (!quote || !cite) {
    return { folio: false, frame: false, accent, art: `<figure class="plate"><div><img src="assets/${spot(fallback)}" alt=""></div><figcaption>${storyHeading(idiom)} «${idiom.name}»</figcaption>${fleuron(motif)}</figure>` };
  }
  return {
    cls: "story-plate quote-plate",
    folio: false,
    accent,
    art: `${wallpaper(`quote${n}`, 1.7)}<div class="roundel">${bullet(motif)}</div>
      <blockquote class="pull"><p>${quote}</p><cite>${cite}</cite></blockquote>${fleuron(motif)}<p class="quote-word">${idiom.name}</p>`,
  };
}

/** Trang ghi chú xuất bản, mặt sau trang tên sách. */
function imprintPage(book: Book, sources: string): Page {
  return {
    cls: "imprint",
    folio: false,
    body: `<div class="ex-libris"><p>This book belongs to</p><i></i></div>${fleuron("sprig")}
      <div class="notes"><p><em>English Idioms: Learn them with Rosie’s family.</em><br>${lessonName(book)} edition, January 2027.<br>Published by Limio, limio.vn.</p>
      <p>Where to read more about each idiom, and where the stories come from: on page ${sources}.</p>
      <p>Pictures, films and audio made with vidgen.vn.</p>
      <p>Set in Libre Caslon and Source Sans.</p></div>`,
  };
}

function contentsPage(book: Book): Page {
  const entry = (label: string, mark = label, cls = "") => `<li class="${cls}"><span>${esc(label)}</span><i></i><b>${pageOf(mark)}</b></li>`;
  const entries = [
    ...["Who this course is for", "Meet Rosie’s family", "How to study a lesson", "Using idioms well"].map((t) => entry(t)),
    entry(`${lessonName(book)}: ${book.topic}`, book.topic, "lesson"),
    ...book.lesson.idioms.map((i) => entry(i.name, i.name, "sub")),
    ...["Quick review", "Practice", "Your sentences", "Lesson summary", "Where to read more"].map((t) => entry(t)),
  ];
  return {
    cls: "contents-page",
    body: `<h2>Contents</h2>${fleuron("sprig")}
      <ol class="contents">${entries.join("")}</ol>
      <div class="medallions">${pictures(book).map((n) => `<img src="${pictureOf(book, n)}" alt="">`).join("")}</div>`,
  };
}

function guidePage(qr: Qr): Page {
  return {
    cls: "guide",
    head: "English Idioms",
    body: `<h2>This book talks to your phone</h2>${fleuron("sprig")}
      <p class="centred"><span class="for-print">Point your phone camera at a square code. It opens the matching film or exercise on limio.vn. The first time, you will be asked to sign in.</span><span class="for-screen">Tap an Open, Play or Quiz button and the matching film or exercise opens. Lessons on limio.vn ask you to sign in the first time.</span></p>
      <div class="seal">${qrBlock(qr, "ei", "The whole course", "Every lesson, film and quiz online.", "", "tall")}</div>
      <ol class="steps"><li><strong>Look at the page</strong> and guess what the picture is saying.</li><li><strong><span class="for-print">Scan the code</span><span class="for-screen">Tap the button</span></strong> to watch Rosie’s family act it out.</li><li><strong>Say it yourself,</strong> then <span class="for-print">write your own sentence on the ruled lines</span><span class="for-screen">type your own sentence on the lines</span>.</li></ol>`,
  };
}

export function whoPage({ intro }: Book): Page {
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

function faces(book: Book, from: number, count = 6) {
  return `<div class="faces">${book.intro.people
    .slice(from, from + count)
    .map(
      (p, i) =>
        `<figure><div class="arch" data-live="${FACES[from + i]}"><img src="assets/${FACES[from + i]}.jpg" alt=""></div><figcaption><strong>${esc(p.name)}</strong><em>${esc(p.age)}</em><span>${esc(p.about)}</span></figcaption></figure>`,
    )
    .join("")}</div>`;
}

export function familyPages(book: Book): Page[] {
  const lead = book.intro.family.replace(/\s*(?:Eight|Twelve) faces you meet in [^.:]*:?\s*$/, "");
  const cut = lead.indexOf(". ") + 1;
  return [
    // Mười hai gương mặt chia 6 + 6 trên HAI trang: số trang nhân vật phải chẵn, nếu lẻ thì mọi trang sau lệch trái/phải và tổng không chia hết cho 4.
    { cls: "family", head: "English Idioms", title: "Meet Rosie’s family", body: `<h2>Meet Rosie’s family</h2><p class="intro-line">${lead.slice(0, cut)}</p>${faces(book, 0)}` },
    { cls: "family", head: "Rosie’s family", body: `<p class="intro-line lower">${lead.slice(cut).trim()}</p>${faces(book, 6)}` },
  ];
}

export function studyPage({ intro }: Book, qr: Qr): Page {
  return {
    cls: "study",
    head: "Before you begin",
    title: "How to study a lesson",
    body: `${headpiece("art-watch.webp", "low")}<h2>How to study a lesson</h2><p class="lede">About thirty minutes, in this order.</p>
      <ol class="steps">${intro.study.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
      <blockquote>${intro.study.rule.html.replace(/<strong>(.*?)<\/strong>\s*/, "<cite>$1</cite>")}</blockquote>
      ${qrBlock(qr, "ei0", "This chapter online", "Read it again on limio.vn, with Rosie’s family.", "", "foot")}`,
  };
}

export function usingPage({ intro }: Book): Page {
  return {
    cls: "using",
    head: "Before you begin",
    title: "Using idioms well",
    body: `${headpiece("art-road.webp", "low")}<h2>Using idioms well</h2><ul class="advice">${intro.using.items.map((s) => `<li>${s}</li>`).join("")}</ul>
      <h2>The road ahead</h2>${table(intro.road)}<p>${intro.road.after}</p>`, // thầy Lâm 12/12/2026: «bỏ cái này đi» — bỏ đoạn «About the sources» (intro.using.sources vẫn được đọc từ bài, chỉ không in)
  };
}

export function openerPage(book: Book): Page {
  return {
    cls: "teal opener",
    folio: false,
    title: book.topic,
    art: `<div class="opener-head"><p>${lessonName(book)}</p><h1>${esc(book.topic)}</h1></div>
      <div class="opener-grid">${pictures(book).map((n) => `<div class="arch" data-drift><img src="${pictureOf(book, n)}" alt=""></div>`).join("")}</div>
      <div class="opener-facts"><span>30 minutes</span><span>${book.lesson.idioms.length} idioms</span><span>${book.quiz.count} questions</span></div>`,
  };
}

export function guessPage(book: Book, qr: Qr): Page {
  const { lesson } = book;
  const rows = lesson.idioms
    .map((idiom, i) => `<div class="match-row"><strong>${idiom.name}</strong><i></i><i></i><span><b>${LETTERS[i]}</b>${esc(lesson.guess.choices[i]!.meaning)}</span></div>`)
    .join("");
  // hai nghĩa dài ba dòng trở lên thì hàng ngắn thu lại, kẻo trang tràn (Book 19 trang 49)
  const long = lesson.guess.choices.filter((c) => c.meaning.length > 90).length > 1;
  return {
    cls: "dense guess",
    head: lessonName(book),
    marks: ["guess"],
    body: `<h2>Guess first</h2><p>${esc(lesson.description)} Before any explanation, draw a line from each phrase to the meaning you think fits. A wrong guess is fine.</p>
      <div class="match${long ? " long" : ""}" data-match="${keyOf(book, "m")}">${rows}</div>
      <p class="small">${lesson.guess.after}</p>
      <h3>After this lesson you can</h3><ul class="goals">${lesson.objectives.items.map((s) => `<li>${s.replace(/(six idioms):[\s\S]*$/, "$1.")}</li>`).join("")}</ul>
      ${book.films ? qrBlock(qr, linkOf(book), "Watch the intro film", "Six pictures, six phrases, no answers yet.", `data-video="intro${codeOf(book)}"`, "foot") : qrBlock(qr, linkOf(book), "Open this lesson online", "Listen to all six and practice them.", "", "foot")}`,
  };
}

/** Micro cho «Say it with Rosie» (luyện nói), một màu. */
const MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>`;
const SPEAKER = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>`;

/** Thành ngữ có nhân vật 3D xem 360°: mã link ngắn (src/lib/bookLinks.ts) của trang riêng `/3d/<khoá>/<mã>`. */
const VIEW_360: Record<string, string> = { "couch potato": "ei3dp" };

/** Ô «Xem 360°» của một thành ngữ (bản in: mã QR; bản online: nút Open bên dưới mã), rỗng nếu thành ngữ chưa có nhân vật 3D. */
function view360(name: string, qr: Qr) {
  const code = VIEW_360[name];
  return code ? `<div class="film-qr view-360 online-ok">${qrBlock(qr, code, "See it in 3D", "Turn the character all the way round.", "")}</div>` : "";
}

/** Luyện nói ngay dưới ô viết (thầy 09/12/2026: «Speak with Rosie nên là tính năng luyện nói và phải nói được … ngay sau cái write,
 *  một tính năng thôi, có icon, họ nói trên điện thoại hoặc máy tính»). Bản online: cả hàng là nút micro (reader.js nghe bằng
 *  nhận dạng giọng nói của trình duyệt rồi Rosie nhận xét); bản in: chỉ cách mở. Cùng mã với ô viết để biết thành ngữ nào. */
function speakRow(key: string) {
  return `<div class="speak" data-speak="${key}"><span class="mic">${MIC}</span><p><b>Say it with Rosie</b>
    <span class="for-print">Open this page in the online book, tap the microphone and say your sentence out loud.</span><span class="for-screen">Tap here, then say your sentence out loud. Rosie listens and helps.</span></p></div>`;
}

export function idiomPages(book: Book, idiom: Idiom, n: number, qr: Qr, has: Has): Page[] {
  const film = filmOf(book, n);
  const { accent, motif } = chapterOf(idiom.name, n);
  const small = (book.number - 1) * 6 + n;
  // thầy 11/12/2026: «vòng tròn số trên để nhân vật» — mặt người đi cùng Rosie trong phim của cụm (mat_nhan_vat.py cắt); chưa có ảnh thì giữ hoạ tiết
  const face = `mat-${codeOf(book)}${"abcdef"[n]}`;
  const medal = has(face) ? `<span class="medal face"><img src="assets/art-${face}.webp" alt=""></span>` : `<span class="medal">${bullet(motif)}</span>`;
  const crest = `<div class="crest">${medal}<p class="numeral">${NUMERALS[n]}</p><h1 class="${idiom.name.length > 16 ? "long" : ""}">${idiom.name}</h1>${idiom.ipa ? `<p class="ipa" lang="en-fonipa">${esc(idiom.ipa)}</p>` : ""}<p>${esc(idiom.definition)}</p></div>`;
  // thầy 08/12/2026: «Chưa có IPA xuất hiện khi giới thiệu idioms à» — trang giới thiệu (khung vòm) có IPA ngay dưới tên
  const seal = book.ar ? `<span class="ar-seal" role="img" aria-label="AR: point your phone camera at this picture">${AR_MARK}</span>` : "";
  // thầy dặn 07/12 và nhắc 08/12: ảnh của khung phim phải khớp phim (nhà Rosie), nên luôn là khung hình của phim;
  // tranh mực đã vẽ chuyển sang trang chữ kế bên, mang theo dấu AR (tệp nhận diện AR dựng từ tranh mực, không phải dựng lại)
  const filmed = `<figure class="still mid" data-video="${film}" data-onpage><img src="assets/phim-${film}.jpg" alt="">${CORNERS}<figcaption>Watch the story</figcaption></figure>
        <div class="motto">${fleuron(motif)}<!--print--><div class="film-qr">${qrBlock(qr, linkOf(book, "abcdef"[n]), "Watch the film", "Scan, then say it with Rosie’s family.", `data-video="${film}"`)}</div><!--/print--><p class="for-screen">Tap the picture to watch the story</p>${view360(idiom.name, qr)}</div>`;
  // chưa có phim: tranh của cụm đứng trong khung, mã QR đưa tới đúng mục để nghe và luyện
  const pictured = `<figure class="still mid"><img src="${pictureOf(book, n + 1)}" alt="">${CORNERS}<figcaption>Picture it</figcaption>${seal}</figure>
        <div class="motto">${fleuron(motif)}<div class="film-qr online-ok">${qrBlock(qr, linkOf(book, "abcdef"[n]), "Hear it and practice", "Listen, repeat, then try it online.", "")}</div>${view360(idiom.name, qr)}</div>`;
  const head = idiom.name;
  const pages: Page[] = [
    {
      cls: "spread-art",
      folio: false,
      frame: false,
      title: esc(idiom.name),
      marks: [idiom.name],
      accent,
      // thầy 05/12: phần thiết kế ở trên, phim ở giữa trang, bỏ tranh nghĩa; bản in đặt mã QR của phim ngay dưới, bản điện tử bấm vào khung phim
      art: `${wallpaper(`wall${codeOf(book)}-${n}`, 1.35)}${crest}
        ${book.films ? filmed : pictured}`,
    },
    {
      cls: "idiom-text",
      head,
      accent,
      // thầy 08/12: trang chữ mở đầu bằng chính thành ngữ; 09/12: «Ipa chỉ cần xuất hiện 1 lần ở trang đầu của idiom» — IPA chỉ ở khung vòm
      body: `<div class="say-name"><p class="name">${esc(idiom.name)}</p></div>
        ${book.films && book.pictures ? `<figure class="ink-ar">${headpiece(`${book.pictures}${n + 1}.webp`)}${seal}</figure>` : headpiece(book.films && !book.pictures ? `ink-${n + 1}.webp` : spot(small))}
        ${book.audio ? `<span class="hear" data-audio="${codeOf(book)}${"abcdef"[n]}" role="img" aria-label="Hear “${esc(idiom.name)}”">${SPEAKER}<b>Hear it</b></span>` : ""}
        <p class="register">${esc(joined(idiom.register))}</p>
        <ul class="examples">${idiom.examples.map((e) => `<li>${bullet(motif)}${markIdiom(e, idiom.name)}</li>`).join("")}</ul>
        ${box(idiom.tip.label, idiom.tip.html)}
        <div class="own"><p>Your own sentence with it</p><div data-write="${keyOf(book, `o${n + 1}`)}"></div></div>
        ${speakRow(keyOf(book, `o${n + 1}`))}`,
    },
  ];
  const { origin } = idiom;
  if (!origin) return pages;
  return [
    ...pages,
    storyOpener(idiom, n, has, small + 6),
    {
      cls: `story-text${origin.paragraphs.join("").length > 560 ? " long-story" : ""}`,
      head,
      accent,
      body: `<div class="story"><h3>${storyHeading(idiom)}</h3><p class="story-title">${esc(origin.title.replace(/^./, (c) => c.toUpperCase()))}</p>${fleuron(motif)}${origin.paragraphs.map((p) => `<p>${p}</p>`).join("")}</div>
        <p class="fine story-sources">Sources: ${origin.sources.map((s) => esc(s.label)).join("; ")}. Read more on page ${pageOf("sources")}.</p>
        ${fleuron(motif, "end-motif")}`,
    },
  ];
}

export function reviewPage(book: Book): Page {
  const { lesson } = book;
  return {
    cls: "dense review-page",
    head: lessonName(book),
    title: "Quick review",
    marks: ["Quick review"],
    body: `${headpiece("art-tailapple.webp", "low")}<h2>Quick review</h2>${table(lesson.review, "review")}
      <h2>Say it, write it</h2>${box(lesson.sayIt.challenge.label, lesson.sayIt.challenge.html, "warm")}
      <div class="own"><div data-write="${keyOf(book, "r1")}"></div></div>
      ${speakRow(keyOf(book, "r1"))}
      <p class="sample"><span>When you have written yours, compare:</span> <em>${lesson.sayIt.sample}</em></p>`,
  };
}

/**
 * «Speak with Rosie» (thầy 08/12/2026: Speaking như Viết nhưng tập trung nói và giao tiếp; sách giấy quét mã để vào). Bản in: mã
 * QR `ei<bài>t` mở phòng nói /talk/english-idioms/<số bài>; sách lật: bấm khối mã là mở phòng. Đứng ngay sau trang «Say it, write it».
 */
export function talkPages(book: Book, qr: Qr): Page[] {
  const { lesson } = book;
  return [
    {
      cls: "dense talk-page",
      head: lessonName(book),
      title: "Speak with Rosie",
      marks: ["Speak with Rosie"],
      body: `${headpiece("art-lantern.webp", "low")}<h2>Speak with Rosie</h2>${fleuron("sprig")}
        <p class="lede">Rosie is your speaking coach. She chats with you about <em>${esc(book.topic.toLowerCase())}</em>, you answer out loud, and after each answer she gives you one tip.</p>
        <p class="bank">${lesson.idioms.map((i) => `<span>${i.name}</span>`).join("")}</p>
        <ol class="steps"><li><strong><span class="for-print">Scan the code</span><span class="for-screen">Tap the code</span></strong> and press the microphone.</li><li><strong>Answer Rosie out loud,</strong> in a whole sentence or two.</li><li><strong>Use all six idioms.</strong> Each one lights up when you say it the right way.</li></ol>
        ${qrBlock(qr, linkOf(book, "t"), "Speak with Rosie", "Talk out loud and use all six idioms.", "", "foot")}`,
    },
  ];
}

export function situationsPage(book: Book): Page {
  const { lesson, quiz } = book;
  return {
    cls: "dense practice",
    head: lessonName(book),
    title: "Practice",
    marks: ["Practice"],
    body: `<h2>Practice</h2>${fleuron("sprig")}<p class="bank">${lesson.idioms.map((i) => `<span>${i.name}</span>`).join("")}</p>
      <h3>Which idiom fits best?</h3>
      <ol class="situations">${quiz.situations.map((s, i) => `<li><p>${esc(s.text)}</p>${ruled(1, keyOf(book, `q${i + 1}`))}</li>`).join("")}</ol>`,
  };
}

export function judgementsPage(book: Book): Page {
  const { lesson, quiz } = book;
  return {
    cls: "dense practice",
    head: lessonName(book),
    body: `<h3>Right or wrong?</h3><p class="lede">Is each idiom used correctly?</p>
      <ol class="situations judgements" start="${quiz.situations.length + 1}">${quiz.judgements.map((j, i) => `<li><p>${markIdiom(esc(j.text).replace(/&#39;/g, "'"), lesson.idioms[j.idiom]!.name)}</p><p class="rw">Right or wrong: <u data-write="${keyOf(book, `t${i + 1}`)}"></u></p></li>`).join("")}</ol>
      ${headpiece("art-taildog.webp", "end-piece")}`,
  };
}

export function fillsPage(book: Book, qr: Qr): Page {
  const { lesson, quiz } = book;
  const s = quiz.situations.length;
  const t = quiz.judgements.length;
  const guess = lesson.idioms.map((i, n) => `${i.name}: ${LETTERS[lesson.guess.choices.findIndex((c) => c.idiom === n)]}`).join("; ");
  const answers = [
    ...quiz.situations.map((x, i) => `${i + 1} ${lesson.idioms[x.answer]!.name}`),
    ...quiz.judgements.map((x, i) => `${s + 1 + i} ${x.correct ? "right" : "wrong"}`),
    ...quiz.fills.map((x, i) => `${s + t + 1 + i} ${x.answer}`),
  ].join("; ");
  return {
    cls: "dense practice",
    head: lessonName(book),
    body: `${headpiece("art-lantern.webp")}<h3>Complete the idiom with one word</h3>
      <ol class="fills" start="${s + t + 1}">${quiz.fills.map((f, i) => `<li><b>${s + t + 1 + i}</b>${esc(f.stem).replace("____", `<u data-write="${keyOf(book, `f${i + 1}`)}"></u>`)}</li>`).join("")}</ol>
      <div class="answers"><p><b>Guess first (page ${pageOf("guess")}).</b> ${guess}.</p><p><b>Answers.</b> ${answers}.</p></div>
      ${qrBlock(qr, linkOf(book, "q"), "Take the quiz online", `${quiz.count} questions, with answers and explanations straight away.`, `data-quiz="${book.films && !book.pictures ? 1 : codeOf(book)}"`, "foot")}`,
  };
}

/** Câu của riêng mình, hai trang đối nhau, mỗi thành ngữ một ô ba dòng. */
export function sentencePages(book: Book): Page[] {
  const half = Math.ceil(book.lesson.idioms.length / 2);
  const list = (from: number, to: number) =>
    `<ol class="writing" start="${from + 1}">${book.lesson.idioms.slice(from, to).map((i, k) => `<li><h3><b>${NUMERALS[from + k]}</b>${i.name}</h3>${ruled(3, keyOf(book, `s${from + k + 1}`))}</li>`).join("")}</ol>`;
  return [
    {
      cls: "own-page",
      head: lessonName(book),
      title: "Your sentences",
      marks: ["Your sentences"],
      body: `${headpiece("art-inkwell.webp", "low")}<h2>Your sentences</h2><p class="lede">One true sentence about your own life for each idiom.</p>${list(0, half)}`,
    },
    { cls: "own-page", head: lessonName(book), body: `<h2>Your sentences, continued</h2>${fleuron("sprig")}${list(half, book.lesson.idioms.length)}${fleuron("sprig", "closing")}` },
  ];
}

/** Trang khép bài: tóm tắt và nghĩa của sáu thành ngữ (thay hai trang ôn và trang nhật ký nói, thầy bỏ 09/12/2026; trang này giữ số trang mỗi bài chẵn để trang trái/phải không lệch). */
export function summaryPage(book: Book): Page {
  const { lesson } = book;
  return {
    cls: "dense summary-page",
    head: lessonName(book),
    title: "Lesson summary",
    marks: ["Lesson summary"],
    body: `${headpiece("art-watch.webp", "low")}<h2>Summary</h2><ul class="goals">${lesson.summary.map((x) => `<li>${x}</li>`).join("")}</ul>
      <h3>Six idioms, six meanings</h3>
      <dl class="meanings">${lesson.idioms.map((i) => `<dt>${i.name}</dt><dd>${esc(i.definition)}</dd>`).join("")}</dl>`,
  };
}

/** Chỉ cuốn một bài: trang ghi chú để tổng số trang vẫn chia hết cho 4 (cuốn nhiều bài không cần vì có trang kẻ chung). */
function notesPage(book: Book): Page {
  return {
    cls: "dense own-page notes-page",
    head: lessonName(book),
    title: "My notes",
    marks: ["My notes"],
    body: `${headpiece("art-inkwell.webp", "low")}<h2>My notes</h2><p class="lede">Anything you want to remember from this lesson: new words, mistakes, questions.</p>${ruled(14, keyOf(book, "notes"))}`,
  };
}

export function sourceCell(idiom: Idiom, qr: Qr) {
  // cụm chưa có hộp nguồn gốc và chưa khai ở lookups.json (nhiều Book sau): dẫn tới trang TÌM KIẾM Wiktionary, ghi rõ là tìm
  const s = idiom.origin?.sources[0] ?? lookupOf(idiom.name) ??
    { label: "Search Wiktionary", url: `https://en.wiktionary.org/w/index.php?search=${encodeURIComponent(idiom.name)}` };
  return `<div class="source-cell"><h3>${idiom.name}</h3><a class="source" href="${esc(s.url)}" target="_blank" rel="noopener" data-link="${esc(s.url)}"><span class="qr-code">${qr(s.url)}<span class="qr-play">${OPEN_ICON}<b>Open</b></span></span><span class="source-text"><b>${esc(s.label)}</b></span></a></div>`;
}

/** Nguồn trải trên hai trang đối nhau (thầy, 05/12): một trang không quá bốn mã, mỗi mã một khối riêng cách xa nhau,
 * để quét bằng điện thoại không nhầm sang mã bên cạnh. Trang phải đồng thời khép cuốn sách. */
/** Một trang sáu mã, mỗi thành ngữ đúng một link (thầy 05/12 tối); trang đối diện khép sách. */
function sourcePages(book: Book, qr: Qr): Page[] {
  return [
    {
      cls: "dense sources-page",
      head: lessonName(book),
      title: "Where to read more",
      marks: ["Where to read more", "sources"],
      body: `<h2>Where to read more</h2>${fleuron("sprig")}<div class="sources">${book.lesson.idioms.map((i) => sourceCell(i, qr)).join("")}</div>`,
    },
    {
      cls: "dense sources-page sources-end",
      head: lessonName(book),
      body: `<div class="the-end">${headpiece("art-slumber.webp")}<p class="end">The end of ${lessonName(book)}</p>
        <p>The whole course continues online at limio.vn.</p></div>`,
    },
  ];
}

function backCover(qr: Qr): Page {
  return {
    cls: "teal back",
    folio: false,
    art: `<div class="back-text"><h2>Some phrases mean more than their words.</h2>${fleuron("sprig")}
      <p>News that spreads like wildfire. Gossip poured out like tea. Guess what each idiom means, watch Rosie’s family act it out, read the stories behind them, then use them yourself.</p></div>
      <div class="back-faces">${["rosie", "arthur", "biscuit"].map((f) => `<div class="arch" data-live="${f}"><img src="assets/${f}.jpg" alt=""></div>`).join("")}</div>
      ${qrBlock(qr, "ei", "Learn with us on Limio", "limio.vn", "", "back-qr")}`,
  };
}

function pagesOf(book: Book, qr: Qr, has: Has): Page[] {
  const pages = [
    cover(book),
    frontisPage(has),
    titlePage(book),
    imprintPage(book, pageOf("sources")),
    contentsPage(book),
    guidePage(qr),
    whoPage(book),
    ...familyPages(book),
    studyPage(book, qr),
    usingPage(book),
    openerPage(book),
    guessPage(book, qr),
    ...book.lesson.idioms.flatMap((idiom, n) => idiomPages(book, idiom, n, qr, has)),
    reviewPage(book),
    situationsPage(book),
    judgementsPage(book),
    fillsPage(book, qr),
    ...sentencePages(book),
    summaryPage(book),
    notesPage(book),
    ...sourcePages(book, qr),
    backCover(qr),
  ];
  return numbered(varyArt(pages, has, book.number));
}

/** Điền số trang vào các chỗ ⟨p:tên⟩. */
export function numbered(pages: Page[]): Page[] {
  const numbers = new Map(pages.flatMap((page, i) => [page.title, ...(page.marks ?? [])].map((mark) => [mark, i + 1] as const)));
  const filled = (s?: string) =>
    s?.replace(/⟨p:([^⟩]+)⟩/g, (_, mark: string) => {
      const n = numbers.get(mark);
      if (!n) throw new Error(`không thấy trang «${mark}»`);
      return String(n);
    });
  return pages.map((page) => ({ ...page, art: filled(page.art), body: filled(page.body) }));
}

/** Dữ liệu cho sách lật ngoài ảnh trang: tên phim, quiz chấm tại chỗ, đường tới quiz trên web. */
export function readerData(book: Book) {
  const data = {
    films: Object.fromEntries([
      [`intro${codeOf(book)}`, `Intro film: ${book.topic}`],
      ...book.lesson.idioms.map((i, n) => [filmOf(book, n), i.name]),
    ]),
    quizLink: `https://limio.vn/q/${linkOf(book, "q")}`,
    lessonLink: `https://limio.vn/q/${linkOf(book)}`,
    idioms: book.lesson.idioms.map((i) => ({ name: i.name, meaning: i.definition })),
    guess: book.lesson.guess.choices,
    quiz: book.quiz,
  };
  // cùng một kiểu dấu câu với trang in; đáp án người học phải gõ và đường dẫn thì giữ nguyên
  const asTyped = new Set(["answer", "quizLink", "lessonLink"]);
  return JSON.parse(JSON.stringify(data, (key, value) => (typeof value === "string" && !asTyped.has(key) ? smartText(value) : value))) as typeof data;
}

/**
 * Bản đọc chữ lớn của từng trang (sách lật trên điện thoại): cùng nội dung, bỏ những thứ chỉ có nghĩa trên giấy
 * (hoa văn, mã QR, địa chỉ để gõ tay, dòng kẻ viết). Chỗ có data-video / data-quiz giữ nguyên để sách lật gắn nút.
 */
export function readingPages(book: Book, qr: Qr, has: Has = () => false): string[] {
  return readingOf(pagesOf(book, qr, has));
}

export function readingOf(pages: Page[]): string[] {
  return pages.map((page) => {
    const content = `${page.art ?? ""}${page.body ?? ""}`
      .replace(/<!--print-->[\s\S]*?<!--\/print-->/g, "")
      .replace(/<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<span class="for-print">[^<]*<\/span>/g, "")
      .replace(/<(div|span) class="qr-code">(?:<span class="qr-play"><b>\w+<\/b><\/span>)?<\/\1>|<span class="qr-url">[^<]*<\/span>/g, "")
      .replace(/(<div class="ruled" data-write="[^"]+">)(?:<i><\/i>)+/g, "$1")
      .replace(/<div class="answers">([\s\S]*?)<\/div>/, '<details class="answers"><summary>Show the answers</summary>$1</details>');
    return typesetHtml(`<article class="${page.cls ?? ""}"${toneStyle(page)}>${content}</article>`);
  });
}

export function renderBook(book: Book, qr: Qr, has: Has = () => false): string {
  return renderPages(pagesOf(book, qr, has), `English Idioms, Lesson ${book.number}`);
}

/** Mặc định là sách English Idioms; sách ngôn ngữ khác truyền tên sách, mã ngôn ngữ và dòng khai phông của mình. */
export type PagesOptions = { lang?: string; bookName?: string; fonts?: string; css?: string[] };
export function renderPages(pages: Page[], title: string, opts: PagesOptions = {}): string {
  const { lang = "en", bookName = "English Idioms", fonts = "Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&family=Charis+SIL", css = [] } = opts;
  const sections = pages.map((page, i) => {
    const n = i + 1;
    const side = n % 2 ? "right" : "left";
    const cover = n === 1 || n === pages.length;
    const border = page.frame === false ? "" : frame(cover ? "none" : side === "right" ? "left" : "right");
    // trang chẵn mang tên sách, trang lẻ mang tên phần
    const head = page.head ? `<header class="runhead">${side === "left" ? bookName : page.head}</header>` : "";
    const folio = page.folio === false ? "" : `<footer class="folio">${n}</footer>`;
    const attrs = `${page.title ? ` data-title="${page.title}"` : ""}${toneStyle(page)}`;
    return `<section class="page ${side} ${page.cls ?? ""}" data-page="${n}"${attrs}>${page.art ?? ""}${border}${head}${page.body ? `<div class="body">${page.body}</div>` : ""}${folio}</section>`;
  });
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${fonts}&display=block" rel="stylesheet">
<link rel="stylesheet" href="book.css">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join("")}</head><body>
${typesetHtml(sections.join("\n"))}
</body></html>`;
}
