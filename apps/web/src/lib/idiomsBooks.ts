/**
 * Bản đồ Book → bài học → thành ngữ của khoá English Idioms, dùng cho các trang công khai `/english-idioms/book-<n>` và
 * `/english-idioms/book-<n>/<thành ngữ>` (SEO sách lật, thầy Lâm 17/12/2026: «cuốn sách này công khai nội dung, hãy SEO cho nó
 * thật tốt»). Hàm thuần, không gọi DB: dữ liệu bài lấy ở `idiomsBooksData.ts`.
 *
 * Bài của khoá đánh số 1–177: Book 1 là bài 1–5 (`BOOK_1`), Book n (2–35) là bài 5(n−1)+1 … 5n, Book 36 («Extra») là bài 176–177
 * (9 cụm). Mã bài và tên mục lấy từ cùng hai nguồn đã dùng để in mã QR trong sách (`bookLinks.ts`, `idiomsBookLessons.json`), nên
 * trang web luôn chỉ vào đúng những cụm sách đã in.
 */
import { BOOK_1 } from "./bookLinks";
import lessonsFrom6 from "./idiomsBookLessons.json";
import { IDIOMS_BOOK_TITLES, IDIOMS_EXTRA_TITLES, IDIOMS_LANDING_PATH } from "./idiomsLanding";

export const IDIOMS_BOOK_COUNT = 36;

export type BookLessonRef = {
  /** Số thứ tự bài trong khoá (Lesson 1 … 177). */
  lesson: number;
  lessonId: string;
  /** Mã mục của từng thành ngữ trong bài (`muc-3-couch-potato`), theo thứ tự trong bài. */
  anchors: string[];
};

const LATER = lessonsFrom6 as unknown as Record<string, [string, string[]]>;

/** Các bài của Book, theo thứ tự; Book ngoài 1–36 → rỗng. */
export function idiomsBookLessons(n: number): BookLessonRef[] {
  if (!Number.isInteger(n) || n < 1 || n > IDIOMS_BOOK_COUNT) return [];
  if (n === 1) return BOOK_1.map(([lessonId, anchors], i) => ({ lesson: i + 1, lessonId, anchors }));
  const first = 5 * (n - 1) + 1;
  const last = n === IDIOMS_BOOK_COUNT ? Object.keys(LATER).length + 5 : 5 * n;
  const out: BookLessonRef[] = [];
  for (let lesson = first; lesson <= last; lesson++) {
    const row = LATER[String(lesson)];
    if (row) out.push({ lesson, lessonId: row[0], anchors: row[1] });
  }
  return out;
}

/** Tên Book: 35 tên theo đề cương, từ Book 36 là nhóm «Extra». */
export const idiomsBookTitle = (n: number): string => IDIOMS_BOOK_TITLES[n - 1] ?? IDIOMS_EXTRA_TITLES[0];

/** `muc-3-couch-potato` → `couch-potato`: đường dẫn của trang thành ngữ. Chỉ có chữ thường, số và dấu gạch ngang. */
export const idiomSlug = (anchor: string): string => anchor.replace(/^muc-\d+-/, "");

export const idiomsBookUrlParam = (n: number): string => `book-${n}`;
export const idiomsBookPath = (n: number): string => `${IDIOMS_LANDING_PATH}/${idiomsBookUrlParam(n)}`;
export const idiomPath = (n: number, slug: string): string => `${idiomsBookPath(n)}/${slug}`;

/** «book-12» → 12; chỉ nhận số 1–36 viết đúng khuôn (không số 0 đứng đầu), còn lại → null. */
export function parseBookParam(param: string): number | null {
  const m = /^book-([1-9]\d?)$/.exec(param);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= IDIOMS_BOOK_COUNT ? n : null;
}

export type IdiomsSitemapPath = { path: string; kind: "book" | "idiom"; lastModified: Date | undefined };

/**
 * URL công khai của các Book và thành ngữ cho sitemap. `lessonUpdatedAt`: mã bài → ngày sửa, chỉ gồm bài khách đọc được
 * (khoá đã đăng, bài và module không ẩn); bài vắng mặt thì cụm của nó không có URL. Ngày sửa lấy từ chính bài, không phải giờ
 * hiện tại: sitemap nói «trang nào cũng vừa đổi» thì Google học cách bỏ qua trường này.
 */
export function idiomsSitemapPaths(lessonUpdatedAt: ReadonlyMap<string, Date | string>): IdiomsSitemapPath[] {
  const when = (id: string): Date | undefined => {
    const v = lessonUpdatedAt.get(id);
    const d = v === undefined ? undefined : new Date(v);
    return d && !Number.isNaN(d.getTime()) ? d : undefined;
  };
  const out: IdiomsSitemapPath[] = [];
  for (let n = 1; n <= IDIOMS_BOOK_COUNT; n++) {
    const lessons = idiomsBookLessons(n).filter((l) => lessonUpdatedAt.has(l.lessonId));
    if (!lessons.length) continue;
    const dates = lessons.map((l) => when(l.lessonId)).filter((d): d is Date => !!d);
    const latest = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : undefined;
    out.push({ path: idiomsBookPath(n), kind: "book", lastModified: latest });
    for (const l of lessons) for (const a of l.anchors) out.push({ path: idiomPath(n, idiomSlug(a)), kind: "idiom", lastModified: when(l.lessonId) });
  }
  return out;
}
