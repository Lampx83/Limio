/**
 * Thẻ flashcard English Idioms. Mã QR in trên thẻ (`/q/ec601e`) mở trang công khai `/cards/english-idioms/601e`. Trang và file in cùng đọc
 * nội dung từ chính bài học bằng `parseIdiomSection`, nên sửa bài trên web là trang thẻ đổi theo.
 */
import { BOOK_1, LESSONS_FROM_6 } from "./bookLinks";

export type CardRef = { code: string; book: number; number: number; lessonId: string; anchor: string };

export type IdiomCard = {
  name: string;
  ipa: string;
  meaning: string;
  examples: string[];
  /** Rỗng khi tranh của cụm còn đang vẽ. */
  picture: string;
  audio: string | null;
  film: { src: string; poster: string | null; captions: string | null } | null;
};

// Book b có năm Lesson (Lesson n toàn khoá = 5·(b−1)+j), mỗi Lesson sáu thẻ: thẻ đánh số 1–30 trong Book. Mã thẻ `<600+n><a–f>`.
const CARDS: CardRef[] = [
  ...BOOK_1.flatMap(([lessonId, anchors], i) => anchors.map((anchor, k) => ({ code: `${601 + i}${"abcdef"[k]}`, book: 1, number: i * 6 + k + 1, lessonId, anchor }))),
  ...Object.entries(LESSONS_FROM_6).flatMap(([n, [lessonId, anchors]]) =>
    anchors.map((anchor, k) => ({ code: `${600 + Number(n)}${"abcdef"[k]}`, book: Math.floor((Number(n) - 1) / 5) + 1, number: ((Number(n) - 1) % 5) * 6 + k + 1, lessonId, anchor })),
  ),
];

export const CARD_CODES = CARDS.map((c) => c.code);

export function cardRef(code: string): CardRef | null {
  return CARDS.find((c) => c.code === code.toLowerCase()) ?? null;
}

export function cardsOfBook(book: number): CardRef[] {
  return CARDS.filter((c) => c.book === book);
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
      if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? whole;
      return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    })
    .replace(/\s+/g, " ")
    .trim();
}

const attr = (tag: string | undefined, name: string): string | null => (tag && new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]) || null;
const tag = (html: string, name: string): string | undefined => new RegExp(`<${name}\\b[^>]*>`).exec(html)?.[0];

export function parseIdiomSection(html: string, anchor: string): IdiomCard | null {
  const start = html.indexOf(`<h3 id="${anchor}"`);
  if (start < 0) return null;
  const next = html.indexOf("<h3 ", start + 4);
  const section = html.slice(start, next < 0 ? undefined : next);

  const name = text(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(section)?.[1] ?? "").replace(/^\d+\.\s*/, "");
  const ipa = text(/<p[^>]*data-ipa[^>]*>([\s\S]*?)<\/p>/.exec(section)?.[1] ?? "");
  const meaning = text(/<p[^>]*><strong>[^<]*<\/strong>\s*—\s*([\s\S]*?)<\/p>/.exec(section)?.[1] ?? "").replace(/\.$/, "");
  const list = /<strong>Examples<\/strong>\s*<\/p>\s*<ul[^>]*>([\s\S]*?)<\/ul>/.exec(section)?.[1] ?? "";
  const examples = [...list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]!));

  const video = tag(section, "video");
  const filmSrc = attr(video, "src");
  const poster = attr(video, "poster");
  const picture = attr(video, "data-picture") ?? attr(tag(section, "img"), "src") ?? poster ?? "";
  if (!name || !meaning) return null;

  return {
    name,
    ipa,
    meaning,
    examples,
    picture,
    audio: attr(tag(section, "audio"), "src"),
    film: filmSrc ? { src: filmSrc, poster, captions: attr(tag(section, "track"), "src") } : null,
  };
}
