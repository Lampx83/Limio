/**
 * Tranh và video đổi mỗi lần vào trang giới thiệu (thầy 11/12/2026: «video ở đây cũng lấy ngẫu nhiên nhé, chọn ngẫu nhiên những cái đã
 * có và hiện, thay vì hiện cố định 1 cái», «2 ảnh trang trí mực nước cũng có thể random cho phong phú»). Chỉ gồm thứ đã làm xong của
 * Book 1: 24 phim (Lesson 1–4), 5 bài hát Lesson, bài hát cả Book, và những tranh mực nhìn là hiểu nghĩa.
 */
export const BOOK1_IDIOMS: readonly (readonly string[])[] = [
  ["practice makes perfect", "lend a hand", "couch potato", "take it easy", "a piece of cake", "get a move on"],
  ["easier said than done", "hit the nail on the head", "get the picture", "don’t judge a book by its cover", "miss the point", "learn by heart"],
  ["love at first sight", "break the ice", "break someone’s heart", "long time no see", "fall in love", "none of someone’s business"],
  ["don’t get your hopes up", "wait and see", "sleep on it", "cross that bridge when one comes to it", "go with the flow", "make up one’s mind"],
  ["scared to death", "green with envy", "peace of mind", "the last straw", "don’t cry over spilled milk", "lose one’s temper"],
];

/** Tranh mực đã soát bằng mắt 11/12 (public/brand/idioms/ink), mã <Lesson>-<thứ tự>. */
export const IDIOMS_INK = ["1-1", "1-2", "1-3", "1-4", "1-5", "1-6", "2-2", "2-6", "3-1", "3-2", "3-3", "3-4", "3-5", "4-2", "4-3", "4-5", "4-6", "5-3", "5-4", "5-5", "5-6"];

export type IdiomsInk = { src: string; idiom: string };

/** `count` phần tử khác nhau, thứ tự ngẫu nhiên. */
function sample<T>(items: readonly T[], count: number, random: () => number): T[] {
  const rest = [...items];
  const n = Math.min(count, rest.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (rest.length - i));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  return rest.slice(0, n);
}

export function pickIdiomsInk(random: () => number = Math.random, count = 2): IdiomsInk[] {
  return sample(IDIOMS_INK, count, random).map((id) => {
    const [lesson, at] = id.split("-").map(Number) as [number, number];
    return { src: `/brand/idioms/ink/${id}.webp`, idiom: BOOK1_IDIOMS[lesson - 1]![at - 1]! };
  });
}

/** `idiom` có là phim; `lesson` có là bài hát của Lesson; không có cả hai là bài hát cuối Book. */
export type IdiomsVideo = { code: string; src: string; poster: string; idiom?: string; lesson?: number };

const video = (code: string, extra: { idiom?: string; lesson?: number } = {}): IdiomsVideo => ({
  code,
  src: `/english-idioms/media/${code}.mp4`,
  poster: `/brand/idioms/films/${code}.webp`,
  ...extra,
});

const FILMS: IdiomsVideo[] = BOOK1_IDIOMS.slice(0, 4).flatMap((idioms, l) => idioms.map((idiom, n) => video(`bai60${l + 1}${"abcdef"[n]}`, { idiom })));
export const IDIOMS_VIDEOS: IdiomsVideo[] = [...FILMS, ...[1, 2, 3, 4, 5].map((n) => video(`song1-l${n}`, { lesson: n })), video("song1")];

/** Bản bài hát cuối Book nằm sẵn trong web, dùng ở máy chủ chưa có sách lật (HUST không có khoá này). */
const BUILT_IN_SONG: IdiomsVideo = { code: "song1", src: "/brand/idioms/song-book1.mp4", poster: "/brand/idioms/song-book1.jpg" };

export type IdiomsVideoPick = { main: IdiomsVideo; more: IdiomsVideo[] };

/** Video khung lớn và bốn phim nhỏ bên dưới. `stored` = máy chủ này có video của sách lật trong kho. */
export function pickIdiomsVideos(random: () => number = Math.random, stored = true): IdiomsVideoPick {
  const main = stored ? IDIOMS_VIDEOS[Math.floor(random() * IDIOMS_VIDEOS.length)]! : BUILT_IN_SONG;
  return { main, more: sample(FILMS.filter((f) => f.code !== main.code), 4, random) };
}

/** Tên tệp được phép phát công khai ở /english-idioms/media/<tên> → mã video; tên khác → null. */
export function idiomsVideoCode(file: string): string | null {
  return IDIOMS_VIDEOS.find((v) => `${v.code}.mp4` === file)?.code ?? null;
}

export function idiomsVideoCaption(v: IdiomsVideo, copy: { filmCap: string; oneFilmCap: string; lessonSongCap: string }): string {
  if (v.idiom) return copy.oneFilmCap.replace("{idiom}", v.idiom);
  if (v.lesson) return copy.lessonSongCap.replace("{n}", String(v.lesson));
  return copy.filmCap;
}
