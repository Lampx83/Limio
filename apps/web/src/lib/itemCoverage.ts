/** Mỗi từ/thành ngữ có những thứ gì: dùng chung cho mọi giáo trình, đọc từ bài học trên web. */
export type ItemWord = {
  term?: string;
  reading?: string;
  meaning?: string;
  example?: string;
  exampleMeaning?: string;
  audioUrl?: string;
  exampleAudioUrl?: string;
  imageUrl?: string;
  note?: string;
};

export type ItemField = { key: keyof ItemWord; label: string; kind: "text" | "audio" | "image" };

/** Thứ tự các thứ một mục có thể có. Mục nào thiếu thì ô đó hiện «chưa có». */
export const ITEM_FIELDS: ItemField[] = [
  { key: "reading", label: "Phiên âm", kind: "text" },
  { key: "meaning", label: "Nghĩa", kind: "text" },
  { key: "example", label: "Ví dụ", kind: "text" },
  { key: "exampleMeaning", label: "Nghĩa của ví dụ", kind: "text" },
  { key: "audioUrl", label: "Tiếng đọc", kind: "audio" },
  { key: "exampleAudioUrl", label: "Tiếng đọc ví dụ", kind: "audio" },
  { key: "imageUrl", label: "Hình", kind: "image" },
];

const has = (w: ItemWord, key: keyof ItemWord) => Boolean(w[key]?.trim());

/**
 * Với mỗi thứ: bao nhiêu mục đã có. Thứ mà không mục nào trong cả giáo trình/Book dùng đến (vd. phiên âm của thành ngữ Việt)
 * thì `used` là false, để trang ghi «không dùng» thay vì tô đỏ như thiếu.
 */
export function coverage(words: ItemWord[]): { field: ItemField; have: number; total: number; used: boolean }[] {
  return ITEM_FIELDS.map((field) => {
    const have = words.filter((w) => has(w, field.key)).length;
    return { field, have, total: words.length, used: have > 0 };
  });
}

export const hasField = has;

const plain = (s: string) =>
  s
    .replace(/&#39;|&#x27;|&apos;|’/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/^\s*(illustration|minh hoạ|minh họa)\s*:\s*/i, "")
    .trim()
    .toLowerCase();

/**
 * Hình của một mục có thể nằm trong bài đọc: ảnh có chú thích (alt) trùng tên mục, hoặc tranh đầu tiên
 * (thẻ ảnh hay `data-picture` của video) nằm dưới tiêu đề «N. tên mục», trước tiêu đề kế tiếp.
 */
export function withBodyPictures<T extends ItemWord>(words: T[], htmls: string[]): T[] {
  const byName = new Map<string, string>();
  const keep = (name: string, src?: string) => {
    if (src && name && !byName.has(name)) byName.set(name, src);
  };
  for (const html of htmls) {
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      const alt = tag.match(/\salt="([^"]+)"/)?.[1];
      if (alt) keep(plain(alt), tag.match(/\ssrc="([^"]+)"/)?.[1]);
    }
    // cắt theo tiêu đề: mỗi đoạn bắt đầu bằng một tiêu đề và chỉ chứa phần thuộc nó
    for (const section of html.split(/(?=<h[1-6]\b)/)) {
      const title = section.match(/^<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1];
      if (!title) continue;
      const name = plain(title.replace(/<[^>]+>/g, "").replace(/^\s*\d+\s*[.)]\s*/, ""));
      keep(name, section.match(/\sdata-picture="([^"]+)"/)?.[1] ?? section.match(/<img\b[^>]*?\ssrc="([^"]+)"/)?.[1]);
    }
  }
  return words.map((w) => (w.imageUrl?.trim() || !w.term ? w : { ...w, imageUrl: byName.get(plain(w.term)) }));
}
