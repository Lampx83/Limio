/**
 * Sách lật đăng trên Limio, đọc ở `/read/<sách>`. Sách là một thư mục tĩnh (dựng bởi
 * scripts/content/english-idioms/book) nằm trong lớp lưu trữ riêng tư; đưa lên bằng scripts/upload-book.ts.
 * Quyền đọc đi theo khoá học của sách.
 */
import type { StorageKey } from "./storage-keys";

/**
 * `feedbackLanguage`: tiếng của lời Rosie nhận xét trong sách. Sách English Idioms là sách Anh–Anh nên luôn là tiếng Anh,
 * dù giao diện limio.vn đang để tiếng Việt (thầy Lâm 08/12/2026: «sách anh anh thì đừng đưa tiếng Việt vào»).
 * Không đặt ⇒ theo tiếng giao diện (sách HSK cho người Việt).
 */
type BookInfo = {
  courseSlug: string;
  feedbackLanguage?: "en" | "vi";
  /** Chỉ người dạy/chấm của khoá mở được (trang làm việc nội bộ, không phải sách cho học viên): học viên đã ghi danh cũng không thấy. */
  staffOnly?: boolean;
};

const BOOKS: Record<string, BookInfo> = {
  "english-idioms": { courseSlug: "english-idioms", feedbackLanguage: "en" },
  // «Mỗi thành ngữ có gì»: chọn Book, chọn thành ngữ, xem mọi thứ đã sinh, thứ dùng chung được đánh dấu (xem scripts/content/english-idioms/xem, 09/12/2026)
  "english-idioms-xem": { courseSlug: "english-idioms", staffOnly: true },
  // HSK: một quyển mẫu cho khoá HSK 1 (Chủ đề 1), dựng bởi scripts/content/hsk-book
  "hsk-1": { courseSlug: "hsk-1-goc" },
  // Book 2–36 (thầy 16/12/2026), dựng bởi scripts/content/english-idioms/book/vol_book.py
  ...Object.fromEntries(Array.from({ length: 35 }, (_, i) => [`english-idioms-${i + 2}`, { courseSlug: "english-idioms", feedbackLanguage: "en" as const }])),
};

export const BOOK_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  jpg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
  pdf: "application/pdf",
  // lời bài hát (Song studio) và câu thoại nghe chép (Dictation) của sách lật; thiếu dòng này thì tệp .json bị upload-book bỏ qua và 404 trên web
  json: "application/json; charset=utf-8",
};

export function findBook(slug: string): BookInfo | null {
  return Object.prototype.hasOwnProperty.call(BOOKS, slug) ? BOOKS[slug]! : null;
}

/** Tệp trong sách: `index.html` hoặc `<thư mục>/<tên>.<đuôi>`; đường dẫn lạ → null. */
/** Sách lật của một khoá (để trang khoá treo đường dẫn); khoá không có sách → null. */
export function bookForCourse(courseSlug: string): string | null {
  return Object.keys(BOOKS).find((book) => BOOKS[book]!.courseSlug === courseSlug && !BOOKS[book]!.staffOnly) ?? null;
}

export function bookFileType(rel: string): string | null {
  const m = /^(?:[a-z]+\/)?[A-Za-z0-9_-]+\.([a-z0-9]+)$/.exec(rel);
  return m ? (BOOK_TYPES[m[1]!] ?? null) : null;
}

export function bookFileKey(slug: string, rel: string): StorageKey {
  return { layer: "private", key: `books/${slug}/${rel}` };
}
