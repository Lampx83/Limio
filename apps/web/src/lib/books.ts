/**
 * Sách lật đăng trên Limio, đọc ở `/read/<sách>`. Sách là một thư mục tĩnh (dựng bởi
 * scripts/content/english-idioms/book) nằm trong lớp lưu trữ riêng tư; đưa lên bằng scripts/upload-book.ts.
 * Quyền đọc đi theo khoá học của sách.
 */
import type { StorageKey } from "./storage-keys";

const BOOKS: Record<string, { courseSlug: string }> = {
  "english-idioms": { courseSlug: "english-idioms" },
  // HSK: một quyển mẫu cho khoá HSK 1 (Chủ đề 1), dựng bởi scripts/content/hsk-book
  "hsk-1": { courseSlug: "hsk-1-goc" },
};

export const BOOK_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  jpg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
  pdf: "application/pdf",
};

export function findBook(slug: string): { courseSlug: string } | null {
  return Object.prototype.hasOwnProperty.call(BOOKS, slug) ? BOOKS[slug]! : null;
}

/** Tệp trong sách: `index.html` hoặc `<thư mục>/<tên>.<đuôi>`; đường dẫn lạ → null. */
/** Sách lật của một khoá (để trang khoá treo đường dẫn); khoá không có sách → null. */
export function bookForCourse(courseSlug: string): string | null {
  return Object.keys(BOOKS).find((book) => BOOKS[book]!.courseSlug === courseSlug) ?? null;
}

export function bookFileType(rel: string): string | null {
  const m = /^(?:[a-z]+\/)?[A-Za-z0-9_-]+\.([a-z0-9]+)$/.exec(rel);
  return m ? (BOOK_TYPES[m[1]!] ?? null) : null;
}

export function bookFileKey(slug: string, rel: string): StorageKey {
  return { layer: "private", key: `books/${slug}/${rel}` };
}
