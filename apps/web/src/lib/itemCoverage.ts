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
