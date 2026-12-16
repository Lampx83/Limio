/** Phần tính toán thuần của add-cards.ts: ghép thẻ với tệp đã tải lên và sửa câu ví dụ sai. */

export type Media = { imageUrl?: string; audioUrl?: string; exampleAudioUrl?: string };
export type Card = Media & {
  id: string;
  term: string;
  meaning: string;
  reading?: string;
  note?: string;
  example?: string;
  exampleMeaning?: string;
};

/** Thẻ cho khối chưa có trên web. */
export function newItems(cards: Card[], media: Record<string, Media>): Card[] {
  return cards.map((c) => ({ ...c, ...media[c.id] }));
}

/** Khối đã có: chỉ điền / thay trường media. Chữ trên web (giảng viên có thể đã sửa) giữ nguyên. */
export function applyMedia<T extends { id?: string } & Media>(items: T[], media: Record<string, Media>): { items: T[]; changed: number } {
  let changed = 0;
  const out = items.map((it) => {
    const m = it.id ? media[it.id] : undefined;
    if (!m) return it;
    const next = { ...it, ...m };
    if ((Object.keys(m) as Array<keyof Media>).some((k) => it[k] !== next[k])) changed++;
    return next;
  });
  return { items: out, changed };
}

/** Câu ví dụ sai trong bài «Từ vựng và phát âm» (rà 11/12/2026): [đang có, sửa thành]. */
export const SENTENCE_FIXES: Array<[string, string]> = [
  [
    "We have art lesson on Monday. — <em>Chúng tôi có tiết học Mỹ thuật vào thứ Hai.</em>",
    "We have an art lesson on Monday. — <em>Chúng tôi có tiết Mỹ thuật vào thứ Hai.</em>",
  ],
  [
    "The village is faraway from the city. — <em>Làng ở xa xôi so với thành phố.</em>",
    "They live in a faraway village. — <em>Họ sống ở một ngôi làng xa xôi.</em>",
  ],
  [
    "We watch the firework in the sky at midnight. — <em>Chúng ta xem pháo hoa trên bầu trời lúc nửa đêm.</em>",
    "We watch the fireworks at midnight. — <em>Chúng tôi xem pháo hoa lúc nửa đêm.</em>",
  ],
];

export function fixSentences(html: string, fixes: Array<[string, string]>): string {
  return fixes.reduce((h, [from, to]) => h.split(from).join(to), html);
}
