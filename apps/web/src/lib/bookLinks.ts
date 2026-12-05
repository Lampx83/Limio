/**
 * Đường ngắn in trong sách giấy: mã QR trỏ tới `/q/<mã>`. Sách đã in thì mã không đổi được nữa, nên bài học dời chỗ
 * hay đổi tên mục thì sửa ĐÍCH ở đây, không đổi mã. Mã đã phát hành không được xoá hay dùng lại cho nội dung khác.
 */
const COURSE = "/learn/english-idioms";
const INTRO = `${COURSE}/lessons/d64b85a8-f39b-467b-b869-b4a920b2f9b7`;
const at = (lesson: string, anchor: string) => `${COURSE}/lessons/${lesson}#${anchor}`;

export const BOOK_FALLBACK = "/catalog/english-idioms";

// Sách Bài 1 của đề cương sáu thành ngữ (mã bài 501): mỗi thành ngữ một mục, phim nằm ở đầu mục.
const L501 = "218916aa-92c8-405e-8f4c-aadc897a4d05";
const L501_SECTIONS = ["make-an-appearance", "spread-like-wildfire", "keep-one-s-ears-open", "lend-an-ear", "beat-around-the-bush", "spill-the-tea"];

// Sách mẫu in theo Bài 1 cũ (4 thành ngữ). Từ 05/12/2026 khoá dạy 6 thành ngữ một bài nên bốn cụm đó nằm ở bốn bài khác nhau.
const LINKS: Record<string, string> = {
  ei: BOOK_FALLBACK,
  ei0: INTRO,
  ei1: COURSE,
  ei1a: at("0ea37900-4e54-4609-acae-0719fdb81ace", "muc-2-smart-cookie"),
  ei1b: at("f825053f-1f9b-4550-bfe1-b80d2725c276", "muc-2-the-apple-of-one-s-eye"),
  ei1c: at("10491245-172a-4af7-8e46-830a63eb4bbd", "muc-1-big-cheese"),
  ei1d: at("e4c6922a-17d2-472e-85fa-3349bf4d2d0b", "muc-5-couch-potato"),
  // Quiz của bài chứa «couch potato», bài đứng trước nhất trong bốn bài.
  ei1q: `${COURSE}/lessons/e4c6922a-17d2-472e-85fa-3349bf4d2d0b?tab=tasks#bai-tap`,
  ei501: `${COURSE}/lessons/${L501}`,
  ...Object.fromEntries(L501_SECTIONS.map((section, i) => [`ei501${"abcdef"[i]}`, at(L501, `muc-${i + 1}-${section}`)])),
  ei501q: `${COURSE}/lessons/${L501}?tab=tasks#bai-tap`,
};

export const BOOK_CODES = Object.keys(LINKS);

export function bookLinkTarget(code: string): string | null {
  const key = code.toLowerCase();
  return Object.prototype.hasOwnProperty.call(LINKS, key) ? LINKS[key]! : null;
}
