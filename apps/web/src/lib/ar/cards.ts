import type { ModelKey, Turntable } from "./models3d";

/**
 * Thẻ hiện trên tranh ở trang AR (docs/tieu-chi/ar-sach.md): nghĩa, ví dụ, tiếng lấy từ danh sách từ; phim lấy từ mục
 * thành ngữ tương ứng trong văn bản bài. Chỉ nhận tệp của kho bài học. Hàm thuần.
 */

export interface ArCard {
  /** Mã mục từ: sự kiện học ghi theo mã, không mang chữ. */
  itemId: string;
  term: string;
  meaning: string;
  example?: string;
  audioUrl?: string;
  film?: { src: string; captions?: string };
  /** Mô hình 3D của thành ngữ (lib/ar/models3d.ts): soi tranh thì nó đứng ngay trên tranh, thay cho phim; có nút đổi sang phim. */
  model?: ModelKey;
  /** Vòng quay dựng sẵn, dùng khi không có mô hình 3D hoặc máy không vẽ được 3D. */
  spin?: Turntable;
}

const asRec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v : undefined);

/** Khoá so khớp tên thành ngữ: bỏ thẻ, số thứ tự, khác biệt về dấu nháy và hoa thường. */
export function termKey(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/&#39;|&#x27;|&apos;|&rsquo;|&#8217;|[’‘]/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/^\s*\d+\.\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
const ours = (url: string | undefined) => (url?.startsWith("/api/lesson-media/") ? url : undefined);

/** Mỗi mục `<h3>` của bài: khoá tên thành ngữ và phần thân tới tiêu đề kế. */
function sectionsOf(html: string): { key: string; body: string }[] {
  // split giữ nhóm bắt: [trước, tiêu đề 1, thân 1, tiêu đề 2, thân 2, ...]
  const parts = html.split(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
  const found: { key: string; body: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) found.push({ key: termKey(parts[i]!), body: parts[i + 1] ?? "" });
  return found;
}

const videoIn = (body: string) => {
  const video = /<video\b[^>]*>[\s\S]*?(?:<\/video>|$)/i.exec(body)?.[0];
  return video ? { tag: /<video\b[^>]*>/i.exec(video)![0], all: video } : null;
};

function filmsOf(html: string): Map<string, NonNullable<ArCard["film"]>> {
  const found = new Map<string, NonNullable<ArCard["film"]>>();
  for (const { key, body } of sectionsOf(html)) {
    const video = videoIn(body);
    const src = video && ours(attr(video.tag, "src"));
    if (!video || !src) continue;
    const captions = ours(attr(/<track\b[^>]*>/i.exec(video.all)?.[0] ?? "", "src"));
    found.set(key, captions ? { src, captions } : { src });
  }
  return found;
}

/**
 * Tranh của từng thành ngữ, để dựng tệp nhận diện: tranh trong bài có `alt` là tên thành ngữ, và tranh gốc của phim
 * (`data-picture`) — sách in có thể dùng tranh nào trong hai.
 */
export function targetPictures(html: string, vocab: unknown[]): { term: string; src: string }[] {
  const images = Array.from(html.matchAll(/<img\b[^>]*>/gi), ([tag]) => ({ key: termKey((attr(tag, "alt") ?? "").replace(/^\s*illustration:\s*/i, "")), src: ours(attr(tag, "src")) }));
  const sections = sectionsOf(html);
  return arCards(html, vocab).flatMap((card) => {
    const key = termKey(card.term);
    const own = images.filter((i) => i.key === key).map((i) => i.src);
    const ofFilm = sections.filter((s) => s.key === key).map((s) => ours(attr(videoIn(s.body)?.tag ?? "", "data-picture")));
    return Array.from(new Set([...own, ...ofFilm].filter((src): src is string => !!src)), (src) => ({ term: card.term, src }));
  });
}

export function arCards(html: string, vocab: unknown[]): ArCard[] {
  const films = filmsOf(html);
  return vocab.flatMap((raw) => {
    const it = asRec(raw);
    const itemId = str(it.id);
    const term = str(it.term);
    const meaning = str(it.meaning);
    if (!itemId || !term || !meaning) return [];
    const card: ArCard = { itemId, term, meaning };
    const example = str(it.example);
    const audioUrl = str(it.audioUrl);
    const film = films.get(termKey(term));
    if (example) card.example = example;
    if (audioUrl) card.audioUrl = audioUrl;
    if (film) card.film = film;
    return [card];
  });
}
