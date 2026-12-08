/**
 * Bài hát của từng Book. Book 1: thầy chọn bản A «Leo's First Week» (06/12/2026), duyệt video karaoke bản 6 và bảo
 * đưa vào sách (08/12/2026). Lời in đúng các dòng chạy chữ trên video (bản hát bỏ bớt vài dòng của lời gốc), điệp khúc
 * in một lần. Thành ngữ của Book viết `{chữ trong bài|bài.thứ tự}` để in đậm kèm số trang của thành ngữ đó.
 */
export type Song = { title: string; about: string; verses: { label: string; lines: string[] }[] };

const CHORUS = { label: "Chorus", lines: ["Leo’s first week, one, two, three,", "Rosie and friends, sing with me!", "Words and stories, big and small,", "Idioms help us, one and all!"] };
const AGAIN = { label: "Chorus", lines: [] };

export const SONGS: Record<number, Song> = {
  1: {
    title: "Leo’s First Week",
    about: "Leo’s first week, in one song.",
    verses: [
      { label: "Monday", lines: ["{Practice makes perfect|1.1}, he says it once more,", "His speech is {a piece of cake|1.5}, for sure,", "Run, Leo, run, the job is here!"] },
      CHORUS,
      { label: "Tuesday", lines: ["{Easier said than done|2.1}, the work piles high,", "Ms. Harper {hits the nail on the head|2.2}, oh my!"] },
      { label: "Wednesday", lines: ["It’s {none of his business|3.6}, Leo just grins,", "A new friend waves, and the day begins."] },
      AGAIN,
      { label: "Thursday", lines: ["{Don’t get your hopes up|4.1}, don’t be sad,", "One good night and he’s feeling glad.", "{Wait and see|4.2}, the answer will come."] },
      { label: "Friday", lines: ["Mr. Pike is {green with envy|5.2}, oh no!", "Biscuit spills milk, but nobody cries,", "“{Don’t cry over spilled milk|5.5}!” Rosie replies."] },
      AGAIN,
      { label: "Saturday", lines: ["Party at Ben’s, the cake is sweet,", "Grandpa and Rosie dance to the beat,", "Leo’s first week, a happy end,", "Thank you, family, thank you, friend!"] },
    ],
  },
};

/** Tên phim của bài hát trong sách lật (videos/song<số Book>.mp4) và mã QR in trên trang (limio.vn/q/eis<số Book>). */
export const songId = (volume: number) => `song${volume}`;
export const songCode = (volume: number) => `eis${volume}`;

/** Các thành ngữ được đánh dấu trong lời: [chữ trong bài, số bài, thứ tự trong bài]. */
export function songIdioms(song: Song): [string, number, number][] {
  return song.verses.flatMap((v) => v.lines.flatMap((l) => [...l.matchAll(/\{([^|}]+)\|(\d+)\.(\d+)\}/g)].map((m) => [m[1]!, Number(m[2]), Number(m[3])] as [string, number, number])));
}
