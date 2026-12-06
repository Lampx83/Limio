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

function filmsOf(html: string): Map<string, NonNullable<ArCard["film"]>> {
  const found = new Map<string, NonNullable<ArCard["film"]>>();
  // split giữ nhóm bắt: [trước, tiêu đề 1, thân 1, tiêu đề 2, thân 2, ...]
  const parts = html.split(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
  for (let i = 1; i < parts.length; i += 2) {
    const video = /<video\b[^>]*>[\s\S]*?(?:<\/video>|$)/i.exec(parts[i + 1] ?? "")?.[0];
    if (!video) continue;
    const src = ours(attr(/<video\b[^>]*>/i.exec(video)![0], "src"));
    if (!src) continue;
    const captions = ours(attr(/<track\b[^>]*>/i.exec(video)?.[0] ?? "", "src"));
    found.set(termKey(parts[i]!), captions ? { src, captions } : { src });
  }
  return found;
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
