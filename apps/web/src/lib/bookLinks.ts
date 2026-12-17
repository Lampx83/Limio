/**
 * Đường ngắn in trong sách giấy: mã QR trỏ tới `/q/<mã>`. Sách đã in thì mã không đổi được nữa, nên bài học dời chỗ
 * hay đổi tên mục thì sửa ĐÍCH ở đây, không đổi mã. Mã đã phát hành không được xoá hay dùng lại cho nội dung khác.
 */
import lessonsFrom6 from "./idiomsBookLessons.json";

const COURSE = "/learn/english-idioms";
const INTRO = `${COURSE}/lessons/d64b85a8-f39b-467b-b869-b4a920b2f9b7`;
const at = (lesson: string, anchor: string) => `${COURSE}/lessons/${lesson}#${anchor}`;

export const BOOK_FALLBACK = "/catalog/english-idioms";

// Sách lật Bài 1 của đề cương sáu thành ngữ (mã bài 501). Từ 06/12/2026 khoá xếp bài dễ lên trước nên sáu cụm đó nằm ở bốn bài.
const L7 = "fb4df631-bf2b-4164-90b5-c1f4a41f2a5a";
const L35 = "466dfb9d-0273-40bf-9e69-641b25b11f1c";
const BOOK_501: [string, string][] = [
  [L35, "muc-6-make-an-appearance"],
  [L7, "muc-4-spread-like-wildfire"],
  ["7f8a2062-b24f-4ef5-bcf2-c0245469fac8", "muc-6-keep-one-s-ears-open"],
  ["84022ec4-2156-499a-910f-11c5ace6a9bc", "muc-1-lend-an-ear"],
  [L35, "muc-3-beat-around-the-bush"],
  [L35, "muc-5-spill-the-tea"],
];

// Sách Book 1 (Lesson 1–5 của đề cương xếp bài dễ lên trước, mã bài 601–605): mã của cụm dẫn tới đúng mục của nó.
export const BOOK_1: [string, string[]][] = [
  // Lesson 1 · Working Hard and Taking It Easy
  ["a351768c-9840-45a0-ad89-1bee461da80b", ["muc-1-practice-makes-perfect", "muc-2-lend-a-hand", "muc-3-couch-potato", "muc-4-take-it-easy", "muc-5-a-piece-of-cake", "muc-6-get-a-move-on"]],
  // Lesson 2 · When Learning Gets Tough
  ["bea4ebb6-7207-410d-9e2b-ea025bf7c7a1", ["muc-1-easier-said-than-done", "muc-2-hit-the-nail-on-the-head", "muc-3-get-the-picture", "muc-4-don-t-judge-a-book-by-its-cover", "muc-5-miss-the-point", "muc-6-learn-by-heart"]],
  // Lesson 3 · When Love Feels New
  ["7007916c-15cc-4d05-899e-e61a508e7684", ["muc-1-love-at-first-sight", "muc-2-break-the-ice", "muc-3-break-someone-s-heart", "muc-4-long-time-no-see", "muc-5-fall-in-love", "muc-6-none-of-someone-s-business"]],
  // Lesson 4 · How to Decide What to Do
  ["7de400a1-faa0-4084-8f08-40364520c082", ["muc-1-don-t-get-your-hopes-up", "muc-2-wait-and-see", "muc-3-sleep-on-it", "muc-4-cross-that-bridge-when-one-comes-to-it", "muc-5-go-with-the-flow", "muc-6-make-up-one-s-mind"]],
  // Lesson 5 · When Worry Makes You Angry
  ["8f1ef221-9f38-4a64-9389-9729fe84dd2e", ["muc-1-scared-to-death", "muc-2-green-with-envy", "muc-3-peace-of-mind", "muc-4-the-last-straw", "muc-5-don-t-cry-over-spilled-milk", "muc-6-lose-one-s-temper"]],
];
const book1 = Object.fromEntries(
  BOOK_1.flatMap(([lesson, anchors], i) => {
    const code = `ei${601 + i}`;
    return [
      [code, `${COURSE}/lessons/${lesson}`],
      [`${code}q`, `${COURSE}/lessons/${lesson}?tab=tasks#bai-tap`],
      // Trang «Speak with Rosie» của Lesson: phòng nói (thầy 08/12/2026).
      [`${code}t`, `/talk/english-idioms/${i + 1}`],
      ...anchors.map((anchor, k) => [`${code}${"abcdef"[k]}`, at(lesson, anchor)]),
    ];
  }),
);

// Sách Book 2–36 (16/12/2026): Lesson n mang mã `ei{600+n}`; mã bài và tên mục lấy từ bản xuất đã dùng để dựng sách.
/** Lesson n (6–177) → [mã bài trên web, các mục cụm theo thứ tự]; dùng cho mã sách lật và thẻ flashcard. */
export const LESSONS_FROM_6 = lessonsFrom6 as unknown as Record<string, [string, string[]]>;
const later = Object.fromEntries(
  Object.entries(LESSONS_FROM_6).flatMap(([n, [lesson, anchors]]) => {
    const code = `ei${600 + Number(n)}`;
    return [
      [code, `${COURSE}/lessons/${lesson}`],
      [`${code}q`, `${COURSE}/lessons/${lesson}?tab=tasks#bai-tap`],
      [`${code}t`, `/talk/english-idioms/${n}`],
      ...anchors.map((anchor, k) => [`${code}${"abcdef"[k]}`, at(lesson, anchor)]),
    ];
  }),
);

// Thẻ flashcard Book 1 (10/12/2026): `ec601e` mở trang công khai của thẻ, không cần đăng nhập (lib/idiomCards.ts).
// Từ 18/12/2026 Book 2–36 cũng có thẻ: Lesson n (6–177) mang mã `ec<600+n><a–f>` như Book 1.
const cards1 = Object.fromEntries(
  [...BOOK_1.flatMap(([, anchors], i) => anchors.map((_, k) => `${601 + i}${"abcdef"[k]}`)), ...Object.entries(LESSONS_FROM_6).flatMap(([n, [, anchors]]) => anchors.map((_, k) => `${600 + Number(n)}${"abcdef"[k]}`))].map(
    (code) => [`ec${code}`, `/cards/english-idioms/${code}`],
  ),
);

// Sách lật HSK 1 (thư mục scripts/content/hsk-book): `hk1` là cả khoá, `hk1q<quyển>l<số bài trong chủ đề>` dẫn tới từng bài của quyển.
// Quyển 1 = Chủ đề 1: Bài mở đầu, Khởi động, Bài khoá 1–3, Bài tập tổng hợp.
const HSK1 = "/learn/hsk-1-goc";
const HSK1_Q1 = [
  "0c986271-0b21-4989-9aae-5cc9d64a8942",
  "47a3e712-9954-451b-ac04-d666d553ee7f",
  "a3ee1a91-0a43-4bc7-b1db-873c95c37518",
  "4104b956-5378-422f-a5aa-3c18c8c258f4",
  "b3ad9275-bdd4-4df1-b209-f29b3f0d1394",
  "731e81de-b962-44e7-96d0-0f2afa249ed5",
];
const hsk1 = Object.fromEntries([["hk1", HSK1], ...HSK1_Q1.map((id, i) => [`hk1q1l${i}`, `${HSK1}/lessons/${id}`])]);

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
  ei501: COURSE,
  ...Object.fromEntries(BOOK_501.map(([lesson, anchor], i) => [`ei501${"abcdef"[i]}`, at(lesson, anchor)])),
  // Quiz của bài giữ nhiều cụm của cuốn này nhất.
  ei501q: `${COURSE}/lessons/${L35}?tab=tasks#bai-tap`,
  ...book1,
  ...later,
  ...cards1,
  ...hsk1,
  // Trang lịch ôn của các Book: thẻ ôn của cả khoá.
  eir: `${COURSE}/flashcards`,
  // Xem 360° (không cần đăng nhập): mỗi nhân vật 3D một trang riêng, lib/ar/models3d.json.
  ei3dp: "/3d/english-idioms/couch-potato",
  // Ống kính AR: giơ điện thoại lên tranh có dấu AR thì tranh chạy phim (trang giới thiệu đầu sách và trang kết).
  eiar: `${COURSE}/ar`,
  // Bài hát của Book (trang «Sing along»): mở thẳng video trong sách lật, không cần đăng nhập. Book 1: «Leo’s First Week».
  eis1: "/read/english-idioms/videos/song1.mp4",
  // Bài hát từng Lesson (trang «Sing along» cuối mỗi Lesson, thầy 08/12/2026).
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`eis1l${n}`, `/read/english-idioms/videos/song1-l${n}.mp4`])),
  // Bài hát Lesson của Book 2–35 (18/12/2026): sách lật của Book b ở /read/english-idioms-<b>; Lesson chưa có video thì sách không in mã này.
  ...Object.fromEntries(
    Array.from({ length: 34 }, (_, i) => i + 2).flatMap((b) => [1, 2, 3, 4, 5].map((n) => [`eis${b}l${n}`, `/read/english-idioms-${b}/videos/song${b}-l${n}.mp4`])),
  ),
};

export const BOOK_CODES = Object.keys(LINKS);

export function bookLinkTarget(code: string): string | null {
  const key = code.toLowerCase();
  return Object.prototype.hasOwnProperty.call(LINKS, key) ? LINKS[key]! : null;
}
