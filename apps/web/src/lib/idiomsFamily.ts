import data from "./idiomsFamilyData.json";

/**
 * Mục «Meet Rosie's family» ở trang giới thiệu: mỗi lần vào web hiện Rosie và 7 người ngẫu nhiên trong số những người đã có video
 * (thầy 11/12/2026). Rosie đứng đầu; 7 người sau xếp theo số thành ngữ họ diễn trong cả 35 Book, nhiều trước ít sau, riêng thú cưng là
 * nhân vật phụ nên đứng cuối (thầy: «PET là nhân vật phụ thôi, để ở cuối»); hình của mỗi người lấy ở một Book bất kỳ. Số liệu và tệp video do scripts/content/english-idioms/film/gia_dinh_web.py làm ra: có thêm video thì
 * chạy lại rồi chép family-*.mp4, family-*-live.jpg vào public/brand/idioms và gia-dinh.json thành idiomsFamilyData.json.
 */
export type IdiomsCast = Record<string, { stories: number; books: Record<string, { idioms: string[]; line?: string }> }>;
export const IDIOMS_CAST: IdiomsCast = data;

export const IDIOMS_FAMILY_SIZE = 8;

const PETS = new Set(["biscuit", "marmalade", "pepper", "clover"]);

/** Book 1: bảy người có 3 động tác (family-<id>.mp4, -2, -3); mọi người khác, mọi Book khác có một. */
const CLIPS_BOOK1: Record<string, number> = { rosie: 3, arthur: 3, ben: 3, oscar: 3, alfie: 3, june: 3, marmalade: 3 };

/** Câu của Book 1 đã chọn tay (08/12/2026), đúng giọng từng người; Alfie và Marmalade không có câu. */
const BOOK1_LINES: Record<string, string> = {
  rosie: "Try again, Daddy. Practice makes perfect!",
  arthur: "Don’t judge a book by its cover, Rosie.",
  claire: "Don’t cry over spilled milk, Alfie.",
  ben: "You hit the nail on the head, Rosie!",
  oscar: "Grandma, I’ll lend a hand with the bread!",
  june: "Ah, peace of mind. Nothing to worry about.",
};

/** Tên tệp hình của một người ở một Book: Book 1 là family-<id>, Book khác là family-<id>_b<N>. */
export const idiomsFamilyImg = (id: string, book: number): string => (book === 1 ? id : `${id}_b${book}`);

export type IdiomsFamilyPick = { id: string; book: number; img: string; clips: number; idioms: string[]; line?: string };

export function pickIdiomsFamily(random: () => number = Math.random, size = IDIOMS_FAMILY_SIZE): IdiomsFamilyPick[] {
  const rest = Object.keys(IDIOMS_CAST).filter((id) => id !== "rosie");
  const count = Math.min(size - 1, rest.length);
  // trộn kiểu Fisher–Yates, chỉ cần `count` vị trí đầu
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (rest.length - i));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const chosen = rest
    .slice(0, count)
    .sort((a, b) => Number(PETS.has(a)) - Number(PETS.has(b)) || IDIOMS_CAST[b]!.stories - IDIOMS_CAST[a]!.stories || a.localeCompare(b));
  return ["rosie", ...chosen].map((id) => {
    const books = Object.keys(IDIOMS_CAST[id]!.books);
    const key = books[Math.floor(random() * books.length)]!;
    const book = Number(key);
    const there = IDIOMS_CAST[id]!.books[key]!;
    return {
      id,
      book,
      img: idiomsFamilyImg(id, book),
      clips: book === 1 ? (CLIPS_BOOK1[id] ?? 1) : 1,
      idioms: there.idioms,
      line: book === 1 ? BOOK1_LINES[id] : there.line,
    };
  });
}
