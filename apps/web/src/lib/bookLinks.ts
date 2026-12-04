/**
 * Đường ngắn in trong sách giấy: mã QR trỏ tới `/q/<mã>`. Sách đã in thì mã không đổi được nữa, nên bài học dời chỗ
 * hay đổi tên mục thì sửa ĐÍCH ở đây, không đổi mã. Mã đã phát hành không được xoá hay dùng lại cho nội dung khác.
 */
const INTRO = "/learn/english-idioms/lessons/d64b85a8-f39b-467b-b869-b4a920b2f9b7";
const LESSON1 = "/learn/english-idioms/lessons/15d99af4-1f5b-4268-a813-31cfb5a8d2a3";

export const BOOK_FALLBACK = "/catalog/english-idioms";

const LINKS: Record<string, string> = {
  ei: BOOK_FALLBACK,
  ei0: INTRO,
  ei1: LESSON1,
  ei1a: `${LESSON1}#muc-1-smart-cookie`,
  ei1b: `${LESSON1}#muc-2-the-apple-of-one-s-eye`,
  ei1c: `${LESSON1}#muc-3-big-cheese`,
  ei1d: `${LESSON1}#muc-4-couch-potato`,
  ei1q: `${LESSON1}?tab=tasks#bai-tap`,
};

export const BOOK_CODES = Object.keys(LINKS);

export function bookLinkTarget(code: string): string | null {
  const key = code.toLowerCase();
  return Object.prototype.hasOwnProperty.call(LINKS, key) ? LINKS[key]! : null;
}
