/** Tài liệu của giảng viên: chia đoạn, và chọn đúng phần thuộc về một bài. Hàm thuần. */
import { SOURCE_LIMIT } from "./outline";

/** Số chữ tài liệu đưa kèm khi soạn một bài; còn chỗ cho dàn bài, bản nháp và phần trả lời trong cửa sổ 32K token. */
export const LESSON_SOURCE_LIMIT = 18_000;
const PIECE = 2_500;
const GAP = "\n\n[…]\n\n";

/** Chia theo đoạn văn; đoạn nào dài hơn `size` thì cắt ở khoảng trắng. Không mất chữ nào. */
export function splitSource(text: string, size: number): string[] {
  const parts: string[] = [];
  for (const paragraph of text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    let rest = paragraph;
    while (rest.length > size) {
      const space = rest.lastIndexOf(" ", size);
      const cut = space > size * 0.6 ? space : size;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
  }
  const pieces: string[] = [];
  for (const part of parts) {
    const last = pieces[pieces.length - 1];
    if (last !== undefined && last.length + part.length + 2 <= size) pieces[pieces.length - 1] = `${last}\n\n${part}`;
    else pieces.push(part);
  }
  return pieces;
}

/** Tiếng Việt viết rời từng âm tiết, nên tính cả cặp âm tiết liền nhau («xác suất») để khỏi khớp nhầm từng chữ lẻ. */
function terms(text: string): string[] {
  const words = text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...words.filter((w) => w.length > 1), ...words.slice(1).map((w, i) => `${words[i]} ${w}`)];
}

export type LessonPlace = { lesson: string; chapter: string; /** vị trí bài trong khoá, 0 đến 1 */ position: number };

/**
 * Phần tài liệu liên quan nhất tới một bài, giữ thứ tự gốc. Tài liệu ngắn thì trả nguyên. Chấm theo số chữ hiếm trùng với
 * tên bài và tên chương; dàn bài bám thứ tự tài liệu nên đoạn ở đúng quãng của bài được cộng điểm.
 */
export function pickSource(text: string, { lesson, chapter, position }: LessonPlace, limit = LESSON_SOURCE_LIMIT): string {
  if (text.length <= limit) return text;
  const pieces = splitSource(text, PIECE);
  const bags = pieces.map((p) => new Set(terms(p)));
  const rarity = (t: string) => Math.log((pieces.length + 1) / (bags.filter((b) => b.has(t)).length + 1));
  const wanted = new Map<string, number>();
  for (const [title, weight] of [[chapter, 1], [lesson, 3]] as const) for (const t of terms(title)) wanted.set(t, rarity(t) * weight);
  const match = bags.map((bag) => [...wanted].reduce((sum, [t, w]) => sum + (bag.has(t) ? w : 0), 0));
  const best = Math.max(...match) || 1;
  const score = match.map((m, i) => m / best + 0.3 * (1 - Math.abs(i / Math.max(pieces.length - 1, 1) - position)));

  const chosen: number[] = [];
  let used = 0;
  for (const i of score.map((_, i) => i).sort((a, b) => score[b]! - score[a]!)) {
    if (used + pieces[i]!.length + GAP.length > limit) break;
    chosen.push(i);
    used += pieces[i]!.length + GAP.length;
  }
  return chosen
    .sort((a, b) => a - b)
    .map((i, n) => (n && i === chosen[n - 1]! + 1 ? "\n\n" : n ? GAP : "") + pieces[i])
    .join("");
}

/** Tài liệu dài quá một lần đọc: các khúc để AI đọc song song rồi ghi lại đề mục của từng khúc. */
export const longSourceParts = (text: string): string[] => (text.length <= SOURCE_LIMIT ? [] : splitSource(text, SOURCE_LIMIT));
