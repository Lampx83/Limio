import { readFileSync } from "node:fs";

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

/**
 * Bài hát từng Lesson (thầy 08/12/2026: «mỗi lesson một bài, đủ idioms… tới idiom nào có cảnh phim của idiom đó», rồi «đưa vào sách, cuối mỗi lesson»).
 * Lời in đúng lời gốc (song/lessons/book1-lN.txt); chỉ in những bài mà bản hát đã đủ mọi thành ngữ (lesson_bg.py báo thiếu thì sinh lại bài).
 */
const CHORUS1 = { label: "Chorus", lines: ["Work hard, play hard, then we take a rest,", "Rosie and her family, doing their best!"] };
const CHORUS2 = { label: "Chorus", lines: ["Learning can be tricky, learning can be slow,", "Step by step together, look how much we know!"] };
const CHORUS3 = { label: "Chorus", lines: ["Hearts can feel so new, hearts can feel so bright,", "Rosie and her family, holding on tight!"] };
const CHORUS4 = { label: "Chorus", lines: ["Think it, plan it, choose it, and then go,", "Rosie and her family, nice and slow!"] };
const CHORUS5 = { label: "Chorus", lines: ["Breathe in, breathe out, let the worry go,", "Rosie and her family help us grow!"] };
export const LESSON_SONGS: Record<number, Record<number, Song>> = {
  1: {
    1: {
      title: "Work Hard, Rest Easy",
      about: "The song of Lesson 1.",
      verses: [
        { label: "Verse 1", lines: ["Pancakes on the floor, so try it one more time,", "{Practice makes perfect|1.1}, and the pancake’s fine!", "Grandma has a job, and Oscar wants to stand,", "“Can I help you, Grandma? Let me {lend a hand|1.2}!”"] },
        CHORUS1,
        { label: "Verse 2", lines: ["Who is on the sofa, watching TV all day?", "Up you get, you {couch potato|1.3}, come outside and play!", "Biscuit in the sunshine knows how to {take it easy|1.4},", "Lying on the grass when the day is breezy.", "This puzzle is a {piece of cake|1.5}, we finish in a flash,", "{Get a move on|1.6}, little snail, to dinner we must dash!"] },
        AGAIN,
      ],
    },
    2: {
      title: "Step by Step",
      about: "The song of Lesson 2.",
      verses: [
        { label: "Verse 1", lines: ["Lifting that big pumpkin? {Easier said than done|2.1}!", "Farmer Joe keeps trying in the morning sun.", "Daddy finds the answer, clear as it can be,", "You {hit the nail on the head|2.2}, Daddy, now I see!", "Oscar takes the picture down and hands it to me,", "Now I {get the picture|2.3}, as happy as can be!"] },
        CHORUS2,
        { label: "Verse 2", lines: ["An old and dusty cover, but the story’s gold,", "{Don’t judge a book by its cover|2.4}, so I’m told.", "Biscuit sniffs my finger, not the moon so bright,", "Oh, you {miss the point|2.5}, Biscuit, look up at the night!", "Say it every evening, every word I’ve read,", "I {learn it by heart|2.6} and keep it in my head."] },
        AGAIN,
      ],
    },
    3: {
      title: "Hearts Feel New",
      about: "The song of Lesson 3.",
      verses: [
        { label: "Verse 1", lines: ["Biscuit sees a friend, and his tail goes wild,", "It’s {love at first sight|3.1}, says the happy child!", "New friends at the table, nobody says a word,", "Cookies {break the ice|3.2}, and laughing can be heard.", "Alfie took my biscuit, crumbs are on the floor,", "Oh, you {break my heart|3.3}, Alfie, I can’t take more!"] },
        CHORUS3,
        { label: "Verse 2", lines: ["Grandma waves to Grandpa, “{Long time no see|3.4}!", "Come and have some tea, and sit here next to me.”", "Uncle Leo blushes, smiling at someone new,", "Did you {fall in love|3.5}, Leo? Is it really true?", "Mr. Pike is peeking, looking over the wall,", "It’s {none of your business|3.6}, Mr. Pike, at all!"] },
        AGAIN,
      ],
    },
    4: {
      title: "Think It, Plan It",
      about: "The song of Lesson 4.",
      verses: [
        { label: "Verse 1", lines: ["Will it fly up high? {Don’t get your hopes up|4.1} yet,", "The wind is very slow today, and the grass is wet.", "A giant egg is sitting in the farmer’s hay,", "We will {wait and see|4.2} what hatches out today."] },
        CHORUS4,
        { label: "Verse 2", lines: ["Leo has to choose, so he will {sleep on it|4.3} tonight,", "Sleep on it, Leo, and the morning will be bright.", "Rosie sees a bridge ahead and worries what will be,", "We’ll {cross that bridge when we come to it|4.4}, says Grandpa, sipping tea."] },
        AGAIN,
        { label: "Verse 3", lines: ["Marmalade is drifting, happy as can be,", "She likes to {go with the flow|4.5}, so lazy and so free.", "Ice cream in the sunshine, melting while we wait,", "{Make up your mind|4.6}, Oscar, before it is too late!"] },
        AGAIN,
      ],
    },
    5: {
      title: "Let the Worry Go",
      about: "The song of Lesson 5.",
      verses: [
        { label: "Verse 1", lines: ["Mr. Pike is shaking, look, a teddy bear!", "He’s {scared to death|5.1} of it, sitting on the chair!", "Grandpa won the prize today, he’s smiling ear to ear,", "Mr. Pike is {green with envy|5.2}, standing very near.", "Grandma in her garden, a dove up in the tree,", "{Peace of mind|5.3} is quiet, calm as calm can be."] },
        CHORUS5,
        { label: "Verse 2", lines: ["One more bit of hay, and the cart begins to sway,", "That’s {the last straw|5.4}, Farmer Joe, take some off today!", "Milk is on the floor, but the cat is having fun,", "{Don’t cry over spilled milk|5.5}, Alfie, what is done is done!", "Mr. Pike is stomping, shouting at a bush,", "Did you {lose your temper|5.6}? Take a breath, don’t rush!"] },
        AGAIN,
      ],
    },
  },
};

/** Video bài hát của một Lesson trong sách lật (videos/song<Book>-l<Lesson>.mp4) và mã QR in trên trang (limio.vn/q/eis<Book>l<Lesson>). */
export const lessonSongId = (volume: number, lesson: number) => `song${volume}-l${lesson}`;
export const lessonSongCode = (volume: number, lesson: number) => `eis${volume}l${lesson}`;

/**
 * Lời bài hát Lesson của Book 2–35: máy làm bài hát (song/make_songs.py) viết lời, song/book_songs.py đổi sang dạng `Song` và ghi
 * `{ volume, lessons }`; vol_book.py đặt đường dẫn trong LESSON_SONGS_JSON. Chỉ Lesson đã có video bài hát mới có trong tệp.
 * Book 1 giữ lời viết tay ở trên.
 */
export function loadLessonSongs(path: string | undefined, target: Record<number, Record<number, Song>> = LESSON_SONGS): void {
  if (!path) return;
  const data = JSON.parse(readFileSync(path, "utf8")) as { volume: number; lessons: Record<string, Song> };
  target[data.volume] = Object.fromEntries(Object.entries(data.lessons).map(([lesson, song]) => [Number(lesson), song]));
}
loadLessonSongs(process.env.LESSON_SONGS_JSON);
