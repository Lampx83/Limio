/**
 * Phòng thi thử / luyện đề: dấu ★ từng câu và cỡ chữ (docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md).
 * Chỉ ở trình duyệt: không gửi máy chủ, không phát event. Mọi đọc/ghi bọc try/catch để chế độ riêng tư hoặc
 * trình duyệt chặn storage không làm hỏng phòng thi (mặc định Vừa, không ★).
 */

export type RoomFontSize = "sm" | "md" | "lg";
export const ROOM_FONT_SIZES: readonly RoomFontSize[] = ["sm", "md", "lg"];
export const ROOM_FONT_LABEL: Record<RoomFontSize, string> = { sm: "Nhỏ", md: "Vừa", lg: "Lớn" };
/** Hệ số phóng của vùng nội dung (CSS `zoom`): câu hỏi và đoạn có lớp cỡ chữ riêng nên không chỉ kế thừa được. */
export const ROOM_FONT_ZOOM: Record<RoomFontSize, number> = { sm: 0.9, md: 1, lg: 1.2 };

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

const FONT_KEY = "exam-room-font";
const flagsKey = (attemptKey: string) => `exam-room-flags:${attemptKey}`;

export function readFontSize(s: StorageLike | null): RoomFontSize {
  try {
    const v = s?.getItem(FONT_KEY);
    return (ROOM_FONT_SIZES as readonly string[]).includes(v ?? "") ? (v as RoomFontSize) : "md";
  } catch {
    return "md";
  }
}

export function writeFontSize(s: StorageLike | null, v: RoomFontSize): void {
  try {
    s?.setItem(FONT_KEY, v);
  } catch {
    /* storage bị chặn: bỏ qua */
  }
}

export function readFlags(s: StorageLike | null, attemptKey: string): Set<string> {
  try {
    const raw = s?.getItem(flagsKey(attemptKey));
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

export function writeFlags(s: StorageLike | null, attemptKey: string, flags: Set<string>): void {
  try {
    s?.setItem(flagsKey(attemptKey), JSON.stringify([...flags]));
  } catch {
    /* storage bị chặn: bỏ qua */
  }
}

export function toggleFlag(flags: Set<string>, questionId: string): Set<string> {
  const next = new Set(flags);
  if (next.has(questionId)) next.delete(questionId);
  else next.add(questionId);
  return next;
}
