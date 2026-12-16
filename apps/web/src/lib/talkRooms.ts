/**
 * Phòng nói với Rosie: mỗi Lesson của sách thành ngữ một phòng, đọc ở `/talk/<sách>/<số bài>`. Trang sách giấy in mã QR tới đúng
 * đường này; sách lật và bài học trên web có nút mở. Chủ đề và thành ngữ cố định ở đây (khớp thẻ của khoá trên limio.vn, 08/12/2026);
 * máy chủ không tin danh sách do trình duyệt gửi. Thêm Book mới = thêm phòng ở đây.
 */
import englishIdiomsMore from "./englishIdiomsTalkRooms.json";

export interface TalkRoomDef {
  book: string;
  lesson: number;
  /** Tên bài, cũng là chủ đề trò chuyện. */
  theme: string;
  terms: string[];
}

const ENGLISH_IDIOMS_BOOK1: [string, string[]][] = [
  ["Working Hard and Taking It Easy", ["practice makes perfect", "lend a hand", "couch potato", "take it easy", "a piece of cake", "get a move on"]],
  ["When Learning Gets Tough", ["easier said than done", "hit the nail on the head", "get the picture", "don't judge a book by its cover", "miss the point", "learn by heart"]],
  ["When Love Feels New", ["love at first sight", "break the ice", "break someone's heart", "long time no see", "fall in love", "none of someone's business"]],
  ["How to Decide What to Do", ["don't get your hopes up", "wait and see", "sleep on it", "cross that bridge when one comes to it", "go with the flow", "make up one's mind"]],
  ["When Worry Makes You Angry", ["scared to death", "green with envy", "peace of mind", "the last straw", "don't cry over spilled milk", "lose one's temper"]],
];

/**
 * Lesson 6–177 (từ 15/12/2026): [số bài, tên bài, sáu cụm]. Sinh từ đề cương `scripts/content/english-idioms/syllabus/syllabus.json`; sáu cụm chính là tên
 * thẻ của bài (đã đối chiếu với DB limio.vn), nên đổi đề cương thì sinh lại tệp này (`talkRooms.test.ts` bắt lệch).
 */
const ENGLISH_IDIOMS_MORE = englishIdiomsMore as [number, string, string[]][];

const ROOMS: Record<string, TalkRoomDef[]> = {
  "english-idioms": [
    ...ENGLISH_IDIOMS_BOOK1.map(([theme, terms], i) => ({ book: "english-idioms", lesson: i + 1, theme, terms })),
    ...ENGLISH_IDIOMS_MORE.map(([lesson, theme, terms]) => ({ book: "english-idioms", lesson, theme, terms })),
  ],
};

export function findTalkRoom(book: string, lesson: unknown): TalkRoomDef | null {
  const n = typeof lesson === "number" ? lesson : typeof lesson === "string" && /^\d{1,3}$/.test(lesson) ? Number(lesson) : NaN;
  if (!Object.prototype.hasOwnProperty.call(ROOMS, book) || !Number.isInteger(n)) return null;
  return ROOMS[book]!.find((r) => r.lesson === n) ?? null;
}

export const talkRoomKey = (r: TalkRoomDef) => `${r.book}/${r.lesson}`;
export const talkRoomPath = (book: string, lesson: number) => `/talk/${book}/${lesson}`;
