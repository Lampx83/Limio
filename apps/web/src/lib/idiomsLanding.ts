/** Chữ của trang giới thiệu khoá English Idioms (/english-idioms). Khoá dạy bằng tiếng Anh nên mặc định "en"; có bản "vi" cho người Việt. */
export type IdiomsLang = "en" | "vi";

export const IDIOMS_SLUG = "english-idioms";
/** Mỗi Book đều đủ ba mươi thành ngữ (năm bài, mỗi bài sáu thành ngữ). */
export const IDIOMS_PER_BOOK = 30;
/** Mỗi Collection 5 Book; thầy chọn gọi nhóm là Collection (tiếng Việt: Bộ) chứ không phải Level, vì độ khó giữa các Book không tăng rõ (08/12/2026). */
export const IDIOMS_COLLECTION_SIZE = 5;
/** Tên 35 Book theo đề cương (scripts/content/english-idioms/syllabus/module_names.json). Tên sách tiếng Anh nên dùng chung cho hai ngôn ngữ. */
export const IDIOMS_BOOK_TITLES = [
  "Everyday Favorites",
  "Out and About",
  "Taking Chances",
  "Home and Heart",
  "Work and Life",
  "Muddles and Making Up",
  "Close Ties and Secrets",
  "Pressure and Praise",
  "Plans and Celebrations",
  "Money and Big Choices",
  "Changing Times",
  "Guests and Rivals",
  "Peace and Fresh Starts",
  "Sharp Eyes and Good Manners",
  "Nerve and Effort",
  "Strong Feelings",
  "Taking the Lead",
  "Joy and Warning Signs",
  "Power and Fortune",
  "Dreams and Characters",
  "Wits and Thrift",
  "Back on Track",
  "Courage and Quiet Words",
  "Brains and Busy Days",
  "The Rise and the Fall",
  "Tricks and Tired Days",
  "Wisdom from Life",
  "People and Their Ways",
  "Never Give Up",
  "Tempers and Loyalty",
  "High Stakes",
  "Sharp Words and Strange Ideas",
  "Old Sayings and Hard Times",
  "Luck, Money and Hard Knocks",
  "Wise Heads and Warm Hearts",
] as const;

/**
 * Book đã có tranh bìa riêng ở public/brand/idioms/covers/book-<n>-v7.webp (thầy duyệt tranh rồi mới thêm số vào đây).
 * Bản v3 (16/12/2026) thay bản v2; bản v5 vẽ lại nền tranh bằng nét mực (thầy 16/12: tranh vẽ không có nền mờ kiểu xoá phông máy ảnh, bia_da_dang.py), bản v4 nhuộm giọt mực quanh mép theo màu tranh (thầy: «tranh màu gì thì vẩy mực màu đó», bia/vay_muc.py). Bản v3: thầy chê «book nào cũng giống nhau, đều có 2 ông cháu ngồi cùng 1 tư thế», nên mỗi bìa vẽ lại từ một cảnh
 * phim của chính Book đó (nơi, người, thú cưng khác nhau) theo nét bìa Book 1 (bia/bia_da_dang.py, bia/lam_bia_web.py).
 * Vẽ lại lần nữa thì đổi đuôi tên tệp, vì ảnh cùng tên còn nằm trong bộ nhớ đệm của trình duyệt.
 */
export const IDIOMS_COVER_ART: ReadonlySet<number> = new Set<number>([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36]);
export const IDIOMS_COVER_VERSION = 7;
export const idiomsCoverArt = (n: number): string | null => (IDIOMS_COVER_ART.has(n) ? `/brand/idioms/covers/book-${n}-v${IDIOMS_COVER_VERSION}.webp` : null);

/** Địa chỉ đọc sách lật: Book 1 giữ đường cũ (đã in trong sách), Book n ở /read/english-idioms-n. */
export const idiomsReadPath = (n: number): string => (n === 1 ? "/read/english-idioms" : `/read/english-idioms-${n}`);

/** Trang bìa sách lật đã dựng (Book 2–36, 16/12/2026): kệ hiện đúng trang bìa như Book 1 nên cả kệ đồng nhất. Dựng lại bìa thì tăng số phiên bản. */
export const idiomsCoverPage = (n: number): string | null => (n >= 2 && n <= 36 ? `/brand/idioms/covers/page-${n}-v1.jpg` : null);

export type IdiomsCollection = { n: number; first: number; last: number; books: Array<{ n: number; name: string }>; extra?: boolean };
/** Chia các Book thành Collection 5 cuốn; Collection cuối có thể ít hơn (35 Book → 7 bộ 5 cuốn; Book 34–35 thêm 08/12/2026 cho Collection 7 đủ 5 cuốn). */
export function idiomsCollections(titles: readonly string[] = IDIOMS_BOOK_TITLES, size = IDIOMS_COLLECTION_SIZE): IdiomsCollection[] {
  const out: IdiomsCollection[] = [];
  for (let i = 0; i < titles.length; i += size) {
    const books = titles.slice(i, i + size).map((name, k) => ({ n: i + k + 1, name }));
    out.push({ n: out.length + 1, first: books[0]!.n, last: books[books.length - 1]!.n, books });
  }
  return out;
}

/**
 * Book 36 trở đi là nhóm «Extra» (thầy 15/12/2026), không xếp vào Collection: cụm bổ sung, ít hơn ba mươi mỗi Book.
 * Đợt đầu là chín cụm có trong giáo trình QQEnglish mà 35 Book chưa có.
 */
export const IDIOMS_EXTRA_TITLES = ["Extra"] as const;

/** Các nút trên kệ sách: bảy Collection rồi tới nhóm Extra. */
export function idiomsShelfGroups(): IdiomsCollection[] {
  const collections = idiomsCollections();
  const books = IDIOMS_EXTRA_TITLES.map((name, k) => ({ n: IDIOMS_BOOK_TITLES.length + k + 1, name }));
  return [...collections, { n: collections.length + 1, first: books[0]!.n, last: books[books.length - 1]!.n, books, extra: true }];
}

/** Trang giới thiệu: bản tiếng Anh ở đường gốc, bản tiếng Việt thêm `?lang=vi`. Mỗi bản là một URL riêng để Google index cả hai. */
/**
 * Một người trong mục «Meet Rosie's family». `about`, `traits`, `loves` là tiểu sử nhân vật, viết bám bảng nhân vật của khoá
 * (cast12.ts, nha-rosie.json) và những gì họ làm trong phim Book 1 (film/book1.py); thầy 08/12/2026: «bấm vào thì xem được chi tiết
 * hơn về nhân vật, tiểu sử, tính cách». Hình, thành ngữ và câu nói theo từng Book lấy ở idiomsFamily.ts, không dịch.
 */
export type IdiomsFamilyMember = { id: string; name: string; role: string; age: string; about: string; traits: string[]; loves: string };

/**
 * Phông có chân của hai trang giới thiệu thành ngữ. Chỉ dùng phông ĐỦ bộ chữ tiếng Việt: Iowan Old Style, Palatino làm vỡ ư, ơ và các
 * dấu chồng trên macOS («Nếm thử» hiện thành «Nếm thủ», thầy báo 11/12/2026). Không đưa chúng vào, kể cả đứng sau Georgia.
 */
export const IDIOMS_SERIF = "Georgia, 'Times New Roman', 'Noto Serif', 'DejaVu Serif', serif";

export const IDIOMS_LANDING_PATH = "/english-idioms";
export const idiomsLandingPath = (lang: IdiomsLang): string => (lang === "vi" ? `${IDIOMS_LANDING_PATH}?lang=vi` : IDIOMS_LANDING_PATH);
/** hreflang của trang giới thiệu; người dùng ngôn ngữ khác rơi về bản tiếng Anh. */
export const IDIOMS_LANDING_LANGUAGES: Record<string, string> = {
  en: idiomsLandingPath("en"),
  vi: idiomsLandingPath("vi"),
  "x-default": idiomsLandingPath("en"),
};
/** Ảnh chia sẻ (bìa Book 1), dùng cho trang giới thiệu, trang khoá và JSON-LD khi khoá chưa có ảnh bìa. */
export const IDIOMS_SHARE_IMAGE = "/brand/idioms/book1-cover-v2.jpg";

export interface IdiomsCopy {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  heroLead: string;
  heroAccent: string;
  intro: string;
  start: string;
  readBook: string;
  /** Nút đọc dưới từng cuốn trên kệ; `{n}` là số Book. */
  readNth: string;
  stats: Array<{ n: string; label: string }>;
  insideTitle: string;
  insideSub: string;
  inside: Array<{ t: string; d: string }>;
  /** Chữ của các demo trong mục «Trong một Book có gì»: phim, câu nghe, chat mẫu, quiz đều lấy từ bài easier said than done (602a). */
  demo: {
    pictureCap: string;
    /** Chú thích của bài hát cuối Book; hai mẫu dưới cho phim («{idiom}») và bài hát của một Lesson («{n}»). */
    filmCap: string;
    oneFilmCap: string;
    lessonSongCap: string;
    scenes: string;
    listen: string;
    sayIt: string;
    chat: Array<{ me?: boolean; text: string }>;
    chatNote: string;
    quizQ: string;
    quizRight: string;
    quizWrong: string;
    reviewDays: string;
    arCap: string;
    arSteps: string[];
    arLive: string;
  };
  booksTitle: string;
  booksSub: string;
  /** Mục «Duyệt từng Book»: liên kết tới trang công khai của mọi Book (/english-idioms/book-<n>), để người đọc và Google đi vào từng cuốn. */
  browseTitle: string;
  browseSub: string;
  bookOpen: string;
  collection: string;
  tasteTitle: string;
  tasteSub: string;
  taste: Array<{ img: string; idiom: string; mean: string }>;
  familyTitle: string;
  familySub: string;
  family: IdiomsFamilyMember[];
  /** Nhãn của khung chi tiết nhân vật (bấm vào chân dung). */
  familyUi: { open: string; /** «{b}» trong inBook là số Book, «{n}» trong count là số thành ngữ. */ traits: string; loves: string; says: string; inBook: string; count: string; close: string; prev: string; next: string };
  bookIntro: string;
  /** Mục nhóm tác giả (thầy 08/12/2026); dữ liệu từng người ở idiomsAuthors.ts. */
  authorsTitle: string;
  authorsSub: string;
  freeTitle: string;
  freeBody: string;
  paperTitle: string;
  paperBody: string;
  closing: string;
  switchTo: string;
  rosieHi: string;
  rosieAlt: string;
  /** Nhãn các ô công nghệ bay quanh Rosie ở lời mời cuối (IdiomsRosieTech). */
  rosieTech: { film: string; scan: string; speak: string; rosie: string; quiz: string };
  switchLabel: string;
  footnote: string;
}

export const IDIOMS_COPY: Record<IdiomsLang, IdiomsCopy> = {
  en: {
    metaTitle: "Learn English Idioms Free with Pictures & Films",
    metaDescription:
      "Learn common English idioms online for free: 30 idioms per Book, each with its meaning, examples, a picture, a short film, audio and a quiz. Pay only for print.",
    eyebrow: "A picture-book course",
    heroLead: "Learn English idioms with",
    heroAccent: "Rosie’s family",
    intro:
      "Every Book teaches thirty idioms in five lessons. Each idiom comes with a picture, a short film, audio you can repeat, and a quiz, so the phrase sticks. Everything online is free.",
    start: "Start free",
    readBook: "Read Book 1",
    readNth: "Read Book {n}",
    stats: [
      { n: "30", label: "idioms in every Book" },
      { n: "5", label: "lessons per Book" },
      { n: "100%", label: "free online" },
    ],
    insideTitle: "What is inside a Book",
    insideSub: "Six ways to meet the same idiom, so you remember it.",
    inside: [
      { t: "A picture for every idiom", d: "A hand-drawn ink-and-watercolor picture that shows the meaning at a glance." },
      { t: "Films and a song", d: "Rosie’s family act each idiom out in a small story. Book 1 ends with a song that brings its idioms back." },
      { t: "Audio to repeat", d: "Hear each idiom and an example sentence, then say it out loud." },
      { t: "Talk with Rosie", d: "Practice the idioms in a short chat and get gentle corrections." },
      { t: "Quizzes and review", d: "Check what you know. Questions you miss come back in your review list, further apart each time you get them right." },
      { t: "Pages that come alive", d: "Point your phone at the printed page and the picture plays its film." },
    ],
    demo: {
      pictureCap: "A real page from Book 1",
      filmCap: "“Leo’s First Week”, the song at the end of Book 1: nine idioms in three minutes",
      oneFilmCap: "“{idiom}”, a short film from Book 1",
      lessonSongCap: "The Lesson {n} song from Book 1",
      scenes: "More films in Book 1",
      listen: "Listen",
      sayIt: "Now say it out loud",
      chat: [
        { text: "Tell me something that is easier said than done for you!" },
        { me: true, text: "Get up at six is easy said than done." },
        { text: "Nice try! We say: “Getting up at six is easier said than done.” Can you say it again?" },
      ],
      chatNote: "Rosie fixes one small thing at a time.",
      quizQ: "“I’ll just stop eating cookies.” “Hmm, that’s …”",
      quizRight: "Yes! It sounds easy, but it is hard to do.",
      quizWrong: "Not quite. Try another one.",
      reviewDays: "Missed a question? It comes back in your review list.",
      arCap: "Hold your phone over a picture with the AR seal in the printed book and it plays its film.",
      arSteps: ["Scan the code at the front of the book", "Allow the camera", "Point at a picture with the AR seal"],
      arLive: "Playing",
    },
    booksTitle: "The Collections",
    booksSub: "Five Books in every Collection, thirty-five Books in all. Every Book is open to read online. Start with Book 1.",
    browseTitle: "Browse every Book",
    browseSub: "Every idiom with its meaning, pronunciation and example sentences, open to read without signing in.",
    bookOpen: "Open now",
    collection: "Collection",
    tasteTitle: "A taste of Book 1",
    tasteSub: "Every idiom has its own hand-drawn picture. Here are six of the thirty.",
    taste: [
      { img: "piece-of-cake", idiom: "a piece of cake", mean: "something very easy" },
      { img: "couch-potato", idiom: "couch potato", mean: "a person who sits and watches TV all day" },
      { img: "break-the-ice", idiom: "break the ice", mean: "start a friendly talk with someone new" },
      { img: "hit-the-nail", idiom: "hit the nail on the head", mean: "say exactly the right thing" },
      { img: "sleep-on-it", idiom: "sleep on it", mean: "wait until tomorrow to decide" },
      { img: "spilled-milk", idiom: "don’t cry over spilled milk", mean: "don’t be sad about what is already done" },
    ],
    familyTitle: "Meet Rosie’s family",
    familySub: "The same people act out the idioms in the films, so you always know who is talking.",
    family: [
      {
        id: "rosie", name: "Rosie", role: "7, takes everything literally", age: "Age 7",
        about: "Rosie hears every idiom word for word. Say “break the ice” and she goes looking for ice. Her mix-ups open most of the films, and they are what help you remember the real meaning.",
        traits: ["curious", "honest", "quick to laugh"], loves: "puzzles, pancakes and Grandpa’s stories",
      },
      {
        id: "arthur", name: "Grandpa Arthur", role: "72, loves old stories", age: "Age 72",
        about: "Rosie’s grandfather has a story for everything and never takes off his flat cap. He practices the violin far more than his dog Biscuit would like.",
        traits: ["patient", "playful", "wise"], loves: "old stories, chess and his telescope",
      },
      {
        id: "claire", name: "Claire", role: "Rosie’s mom", age: "Age 38",
        about: "Rosie’s mom is a team leader at work and the calm one at home. Spilled milk or burnt cake, she helps everyone move on. Marmalade the cat is hers.",
        traits: ["calm", "organized", "kind"], loves: "a good plan and a quiet sofa, when Marmalade allows it",
      },
      {
        id: "ben", name: "Ben", role: "runs a bakery café", age: "Age 40",
        about: "Rosie’s dad runs a bakery café. He cheers everyone on, flips pancakes for the family, and believes a plate of cookies can break the ice with anyone.",
        traits: ["cheerful", "warm", "encouraging"], loves: "pancakes, cookies and a busy café",
      },
      {
        id: "oscar", name: "Oscar", role: "9, the curious neighbor", age: "Age 9",
        about: "The boy next door wears round glasses, asks how everything works, and always has a new trick to show Rosie.",
        traits: ["curious", "clever", "adventurous"], loves: "experiments, puzzles and Grandma June’s bread",
      },
      {
        id: "alfie", name: "Alfie", role: "4, copies everything", age: "Age 4",
        about: "Rosie’s little brother copies whatever the others do. He wears his green dinosaur suit nearly every day and takes his wooden spoon everywhere.",
        traits: ["playful", "cheeky", "loving"], loves: "his dinosaur suit, his wooden spoon and his big sister",
      },
      {
        id: "june", name: "Grandma June", role: "gardener, full of sayings", age: "Age 69",
        about: "Rosie’s grandmother keeps the garden, bakes bread, and has an old saying for every moment. She is always glad to lend a hand.",
        traits: ["gentle", "wise", "generous"], loves: "her garden, fresh bread and tea with friends",
      },
      {
        id: "marmalade", name: "Marmalade", role: "a proud ginger cat", age: "Claire’s cat",
        about: "A proud ginger cat who is sure the sofa belongs to her. She goes with the flow, as long as the flow ends in a sunny spot.",
        traits: ["proud", "lazy", "secretly sweet"], loves: "the sofa, sunny windows and being admired",
      },
      {
        id: "leo", name: "Leo", role: "23, Rosie’s uncle, new at work", age: "Age 23",
        about: "Rosie’s uncle has just started his first office job. He is tall, a little clumsy and tries very hard, so he often learns an idiom the awkward way.",
        traits: ["eager", "nervous", "hopeful"], loves: "doing well at work and long talks with Maya",
      },
      {
        id: "maya", name: "Maya", role: "22, a student, Leo’s best friend", age: "Age 22",
        about: "Maya is a student who is rarely without her headphones. She is Leo’s best friend: she listens well, thinks fast and tells him the truth.",
        traits: ["friendly", "sharp", "honest"], loves: "music, her studies and her friends",
      },
      {
        id: "harper", name: "Ms. Harper", role: "56, the company director", age: "Age 56",
        about: "Ms. Harper runs the company. She is strict about deadlines and always fair, and a well-chosen idiom is her way of making a point.",
        traits: ["calm", "strict", "fair"], loves: "a clear plan and work done well",
      },
      {
        id: "pike", name: "Mr. Pike", role: "52, the show-off next door", age: "Age 52",
        about: "The neighbor who has to have the biggest and the best of everything. His clever little schemes usually end with the joke on him.",
        traits: ["boastful", "sly", "dramatic"], loves: "showing off and his bow ties",
      },
      {
        id: "biscuit", name: "Biscuit", role: "a scruffy, happy dog", age: "Grandpa’s dog",
        about: "Grandpa Arthur’s scruffy little dog. He turns up wherever there is food, and he takes every idiom about animals very personally.",
        traits: ["loyal", "bouncy", "greedy"], loves: "snacks, walks and Grandpa, but not the violin",
      },
      {
        id: "ivy", name: "Ivy", role: "11, the bookworm cousin", age: "Age 11",
        about: "Rosie’s older cousin reads everything and loves explaining it. When someone gets an idiom wrong, Ivy already has the answer.",
        traits: ["bookish", "clever", "helpful"], loves: "thick books and being asked a question",
      },
      {
        id: "tilly", name: "Tilly", role: "8, mad about soccer", age: "Age 8",
        about: "Rosie’s classmate never goes far without her soccer ball. She wants to win at everything, even a spelling game.",
        traits: ["competitive", "energetic", "brave"], loves: "soccer, races and winning",
      },
      {
        id: "jasper", name: "Jasper", role: "15, the teenage cousin", age: "Age 15",
        about: "Rosie’s teenage cousin would rather do it tomorrow. He has a dry answer for everything, but he is kinder than he lets on.",
        traits: ["laid-back", "sarcastic", "cool"], loves: "his skateboard, sleeping in and a good comeback",
      },
      {
        id: "dalton", name: "Mr. Dalton", role: "47, Rosie’s teacher", age: "Age 47",
        about: "Rosie’s teacher is gentle and patient, and he is forever looking for the glasses that are on top of his head.",
        traits: ["kind", "patient", "absent-minded"], loves: "a good question and a fresh box of chalk",
      },
      {
        id: "dani", name: "Coach Dani", role: "31, the sports coach", age: "Age 31",
        about: "The neighborhood coach, with her whistle always ready. When an idiom comes from a game or a race, she is the one to show it.",
        traits: ["energetic", "direct", "encouraging"], loves: "morning runs, team games and a loud whistle",
      },
      {
        id: "amara", name: "Dr. Amara", role: "44, the neighborhood doctor", age: "Age 44",
        about: "The doctor everyone on the street goes to. She listens first, and explains an idiom about health as calmly as she takes a temperature.",
        traits: ["calm", "caring", "wise"], loves: "healthy patients and a quiet cup of tea",
      },
      {
        id: "grace", name: "Officer Grace", role: "35, the neighborhood police officer", age: "Age 35",
        about: "She knows everyone on the street by name. When somebody is caught red-handed, Officer Grace is usually the one who caught them.",
        traits: ["fair", "alert", "friendly"], loves: "a calm street and honest answers",
      },
      {
        id: "joe", name: "Farmer Joe", role: "61, runs the farm", age: "Age 61",
        about: "Farmer Joe runs the farm with his big hands and even bigger laugh. He knows the weather, the animals and every old farm saying.",
        traits: ["hearty", "practical", "generous"], loves: "his animals, good weather and Clover the pony",
      },
      {
        id: "pennington", name: "Mrs. Pennington", role: "63, loves a bit of gossip", age: "Age 63",
        about: "The neighbor with the tallest hairdo and the longest list of news. If something has happened, she has already told three people.",
        traits: ["chatty", "nosy", "well-meaning"], loves: "gossip, brooches and her parrot Pepper",
      },
      {
        id: "pepper", name: "Pepper", role: "a parrot who repeats everything", age: "Mrs. Pennington’s parrot",
        about: "Mrs. Pennington’s gray parrot hears everything and repeats it at the worst moment. Idioms are the best part to repeat.",
        traits: ["noisy", "cheeky", "clever"], loves: "attention, seeds and the last word",
      },
      {
        id: "clover", name: "Clover", role: "a small, stubborn pony", age: "Farmer Joe’s pony",
        about: "A small chestnut pony whose mane falls over its eyes. Clover trots in whenever an idiom is about horses, and often when it is not.",
        traits: ["gentle", "stubborn", "sweet"], loves: "carrots, a good brush and a nap",
      },
      {
        id: "nina", name: "Nina", role: "29, the careful accountant", age: "Age 29",
        about: "Claire’s colleague looks after the company’s money and worries ahead of time, so she always has a backup plan.",
        traits: ["careful", "organized", "a worrier"], loves: "neat numbers and a plan B",
      },
    ],
    familyUi: { open: "More about", traits: "Personality", loves: "Loves", says: "In the story", inBook: "In Book {b}", count: "{n} idioms", close: "Close", prev: "Previous", next: "Next" },
    bookIntro: "Book 1: Everyday Favorites",
    authorsTitle: "Who wrote the books",
    authorsSub: "Four university lecturers in Hanoi who teach, build learning tools, and study how people learn.",
    freeTitle: "Learn online for free",
    freeBody: "Every lesson, film, audio, quiz and flip book on Limio is free. Create an account and begin.",
    paperTitle: "Pay only for paper",
    paperBody:
      "If you like to hold a real book, the printed edition is the only part you pay for. Its QR codes open the same films and quizzes. Ordering opens soon.",
    closing: "Ready for your first idiom?",
    switchTo: "Tiếng Việt",
    rosieHi: "Hi, I'm Rosie! Come and learn idioms with my family.",
    rosieAlt: "Rosie holding a storybook and a phone playing an idiom film, with her dog Biscuit at her feet",
    rosieTech: { film: "Short films", scan: "Scan the book", speak: "Speak with Rosie", rosie: "Rosie checks your sentence", quiz: "Quick quiz" },
    switchLabel: "Xem trang bằng tiếng Việt",
    footnote: "English Idioms is a Limio course.",
  },
  vi: {
    metaTitle: "Học thành ngữ tiếng Anh miễn phí qua tranh và phim",
    metaDescription:
      "Học thành ngữ tiếng Anh (English idioms) miễn phí: mỗi Book 30 thành ngữ, có nghĩa, ví dụ, tranh, phim ngắn, audio và bài kiểm tra. Chỉ trả tiền sách in.",
    eyebrow: "Khoá học bằng sách tranh",
    heroLead: "Học thành ngữ tiếng Anh cùng",
    heroAccent: "nhà Rosie",
    intro:
      "Mỗi Book dạy ba mươi thành ngữ trong năm bài. Mỗi thành ngữ có tranh, phim ngắn, audio để nhắc lại và bài kiểm tra, để bạn nhớ lâu. Mọi thứ trực tuyến đều miễn phí.",
    start: "Học miễn phí",
    readBook: "Đọc Book 1",
    readNth: "Đọc Book {n}",
    stats: [
      { n: "30", label: "thành ngữ mỗi Book" },
      { n: "5", label: "bài mỗi Book" },
      { n: "100%", label: "miễn phí trực tuyến" },
    ],
    insideTitle: "Trong một Book có gì",
    insideSub: "Sáu cách gặp cùng một thành ngữ để bạn nhớ nó.",
    inside: [
      { t: "Một tranh cho mỗi thành ngữ", d: "Tranh vẽ tay bằng mực và màu nước, nhìn là hiểu nghĩa." },
      { t: "Phim và bài hát", d: "Gia đình Rosie diễn từng thành ngữ trong một câu chuyện nhỏ. Book 1 khép lại bằng một bài hát gom các thành ngữ đã học." },
      { t: "Audio để đọc theo", d: "Nghe thành ngữ và câu ví dụ, rồi nói to lên." },
      { t: "Trò chuyện với Rosie", d: "Luyện các thành ngữ trong một đoạn chat ngắn và được sửa nhẹ nhàng." },
      { t: "Kiểm tra và ôn tập", d: "Kiểm tra điều đã biết. Câu làm sai sẽ quay lại trong mục Ôn tập, giãn dần mỗi lần bạn làm đúng." },
      { t: "Trang sách biết chuyển động", d: "Đưa điện thoại lên trang in, bức tranh sẽ chiếu phim của nó." },
    ],
    demo: {
      pictureCap: "Một trang thật trong Book 1",
      filmCap: "«Leo’s First Week», bài hát cuối Book 1: chín thành ngữ trong ba phút",
      oneFilmCap: "«{idiom}», phim ngắn trong Book 1",
      lessonSongCap: "Bài hát của Lesson {n}, Book 1",
      scenes: "Thêm phim trong Book 1",
      listen: "Nghe",
      sayIt: "Giờ bạn nói to lên",
      chat: [
        { text: "Tell me something that is easier said than done for you!" },
        { me: true, text: "Get up at six is easy said than done." },
        { text: "Nice try! We say: “Getting up at six is easier said than done.” Can you say it again?" },
      ],
      chatNote: "Rosie sửa từng lỗi nhỏ một, nhẹ nhàng.",
      quizQ: "“I’ll just stop eating cookies.” “Hmm, that’s …”",
      quizRight: "Đúng rồi! Nghe thì dễ, làm mới khó.",
      quizWrong: "Chưa đúng. Thử đáp án khác nhé.",
      reviewDays: "Làm sai câu nào, câu đó sẽ quay lại trong mục Ôn tập.",
      arCap: "Đưa điện thoại lên tranh có dấu AR trong sách in, tranh sẽ chiếu phim của nó.",
      arSteps: ["Quét mã ở đầu sách", "Cho phép dùng camera", "Hướng vào tranh có dấu AR"],
      arLive: "Đang chiếu",
    },
    booksTitle: "Các Bộ sách",
    booksSub: "Mỗi Bộ năm Book, tất cả ba mươi lăm Book. Book nào cũng đọc được trực tuyến. Bắt đầu với Book 1.",
    browseTitle: "Duyệt từng Book",
    browseSub: "Mọi thành ngữ kèm nghĩa, phiên âm và câu ví dụ (bằng tiếng Anh), đọc thoải mái không cần đăng nhập.",
    bookOpen: "Mở học ngay",
    collection: "Bộ",
    tasteTitle: "Nếm thử Book 1",
    tasteSub: "Mỗi thành ngữ có một bức tranh vẽ tay riêng. Đây là sáu trong ba mươi bức.",
    taste: [
      { img: "piece-of-cake", idiom: "a piece of cake", mean: "việc rất dễ" },
      { img: "couch-potato", idiom: "couch potato", mean: "người suốt ngày ngồi xem tivi" },
      { img: "break-the-ice", idiom: "break the ice", mean: "mở lời làm quen cho bớt ngại" },
      { img: "hit-the-nail", idiom: "hit the nail on the head", mean: "nói trúng phóc" },
      { img: "sleep-on-it", idiom: "sleep on it", mean: "để mai hẵng quyết định" },
      { img: "spilled-milk", idiom: "don’t cry over spilled milk", mean: "đừng tiếc điều đã qua" },
    ],
    familyTitle: "Làm quen với nhà Rosie",
    familySub: "Những người này diễn các thành ngữ trong phim, nên bạn luôn biết ai đang nói.",
    family: [
      {
        id: "rosie", name: "Rosie", role: "7 tuổi, hiểu mọi thứ theo nghĩa đen", age: "7 tuổi",
        about: "Rosie nghe thành ngữ nào cũng hiểu từng chữ. Nghe “break the ice” là em đi tìm đá. Những lần hiểu nhầm của em mở đầu phần lớn các phim, và chính chúng giúp bạn nhớ nghĩa thật.",
        traits: ["tò mò", "thật thà", "hay cười"], loves: "xếp hình, bánh kếp và chuyện ông kể",
      },
      {
        id: "arthur", name: "Grandpa Arthur", role: "72 tuổi, mê kể chuyện xưa", age: "72 tuổi",
        about: "Ông của Rosie chuyện gì cũng có một câu chuyện xưa để kể, và chẳng bao giờ bỏ chiếc mũ nồi. Ông tập violin nhiều hơn hẳn mức chú chó Biscuit chịu nổi.",
        traits: ["kiên nhẫn", "vui tính", "thông thái"], loves: "chuyện xưa, cờ vua và chiếc kính thiên văn",
      },
      {
        id: "claire", name: "Claire", role: "mẹ của Rosie", age: "38 tuổi",
        about: "Mẹ Rosie là trưởng nhóm ở công ty và là người bình tĩnh nhất nhà. Sữa đổ hay bánh cháy, mẹ đều giúp cả nhà cho qua. Cô mèo Marmalade là của mẹ.",
        traits: ["điềm tĩnh", "ngăn nắp", "tốt bụng"], loves: "một kế hoạch rõ ràng và chiếc sofa yên tĩnh, khi Marmalade chịu nhường",
      },
      {
        id: "ben", name: "Ben", role: "chủ tiệm bánh và cà phê", age: "40 tuổi",
        about: "Bố Rosie mở một tiệm bánh kiêm cà phê. Bố hay cổ vũ mọi người, lật bánh kếp cho cả nhà, và tin rằng một đĩa bánh quy làm quen được với bất kỳ ai.",
        traits: ["vui vẻ", "ấm áp", "hay động viên"], loves: "bánh kếp, bánh quy và tiệm đông khách",
      },
      {
        id: "oscar", name: "Oscar", role: "9 tuổi, cậu hàng xóm tò mò", age: "9 tuổi",
        about: "Cậu bé nhà bên đeo kính tròn, cái gì cũng hỏi vì sao, và lúc nào cũng có trò mới để khoe Rosie.",
        traits: ["tò mò", "lanh lợi", "thích phiêu lưu"], loves: "thí nghiệm, xếp hình và bánh mì của bà June",
      },
      {
        id: "alfie", name: "Alfie", role: "4 tuổi, bắt chước mọi thứ", age: "4 tuổi",
        about: "Em trai Rosie ai làm gì cũng bắt chước theo. Em mặc bộ đồ khủng long xanh gần như ngày nào cũng mặc, và đi đâu cũng mang theo chiếc thìa gỗ.",
        traits: ["ham chơi", "tinh nghịch", "tình cảm"], loves: "bộ đồ khủng long, chiếc thìa gỗ và chị gái",
      },
      {
        id: "june", name: "Grandma June", role: "làm vườn, hay nói tục ngữ", age: "69 tuổi",
        about: "Bà của Rosie chăm khu vườn, nướng bánh mì, và lúc nào cũng có một câu tục ngữ hợp chuyện. Bà luôn sẵn lòng giúp một tay.",
        traits: ["hiền hậu", "thông thái", "hào phóng"], loves: "khu vườn, bánh mì mới nướng và uống trà cùng bạn bè",
      },
      {
        id: "marmalade", name: "Marmalade", role: "cô mèo vàng kiêu kỳ", age: "Mèo của Claire",
        about: "Cô mèo vàng kiêu kỳ, tin chắc chiếc sofa là của mình. Cô sẵn lòng “go with the flow”, miễn là dòng chảy dừng ở chỗ có nắng.",
        traits: ["kiêu kỳ", "lười biếng", "ngọt ngào ngầm"], loves: "chiếc sofa, cửa sổ đầy nắng và được khen",
      },
      {
        id: "leo", name: "Leo", role: "23 tuổi, cậu của Rosie, mới đi làm", age: "23 tuổi",
        about: "Cậu của Rosie vừa đi làm ở văn phòng. Cậu cao lêu nghêu, hơi vụng mà lúc nào cũng cố hết sức, nên hay hiểu ra một thành ngữ sau một phen lúng túng.",
        traits: ["nhiệt tình", "hay run", "lạc quan"], loves: "làm tốt việc được giao và trò chuyện với Maya",
      },
      {
        id: "maya", name: "Maya", role: "22 tuổi, sinh viên, bạn thân của Leo", age: "22 tuổi",
        about: "Maya là sinh viên, đi đâu cũng đeo tai nghe. Là bạn thân của Leo, cô biết lắng nghe, nghĩ nhanh và luôn nói thật với cậu.",
        traits: ["thân thiện", "nhanh trí", "thẳng thắn"], loves: "âm nhạc, việc học và bạn bè",
      },
      {
        id: "harper", name: "Ms. Harper", role: "56 tuổi, giám đốc công ty", age: "56 tuổi",
        about: "Bà Harper điều hành công ty. Bà nghiêm chuyện đúng hạn nhưng luôn công bằng, và hay dùng đúng một thành ngữ để nói trúng điều cần nói.",
        traits: ["điềm tĩnh", "nghiêm khắc", "công bằng"], loves: "kế hoạch rõ ràng và việc làm đến nơi đến chốn",
      },
      {
        id: "pike", name: "Mr. Pike", role: "52 tuổi, ông hàng xóm thích khoe", age: "52 tuổi",
        about: "Ông hàng xóm cái gì cũng phải to nhất, xịn nhất. Mấy mưu vặt của ông thường kết thúc bằng việc chính ông bị cười.",
        traits: ["khoác lác", "láu cá", "làm quá"], loves: "khoe của và đeo nơ",
      },
      {
        id: "biscuit", name: "Biscuit", role: "chú chó lông xù vui tính", age: "Chó của ông",
        about: "Chú chó nhỏ lông xù của ông Arthur. Chỗ nào có đồ ăn là có Biscuit, và thành ngữ nào nói về con vật chú cũng tưởng là nói mình.",
        traits: ["trung thành", "hiếu động", "tham ăn"], loves: "quà vặt, đi dạo và ông, trừ tiếng vĩ cầm",
      },
      {
        id: "ivy", name: "Ivy", role: "11 tuổi, chị họ mê đọc sách", age: "11 tuổi",
        about: "Chị họ của Rosie đọc đủ thứ và thích giải thích. Ai hiểu sai một thành ngữ là Ivy đã có sẵn câu trả lời.",
        traits: ["ham đọc", "thông minh", "hay giúp"], loves: "sách dày và được hỏi bài",
      },
      {
        id: "tilly", name: "Tilly", role: "8 tuổi, mê bóng đá", age: "8 tuổi",
        about: "Bạn cùng lớp của Rosie, đi đâu cũng ôm quả bóng. Chơi gì Tilly cũng muốn thắng, kể cả trò đánh vần.",
        traits: ["hiếu thắng", "năng nổ", "gan dạ"], loves: "bóng đá, chạy thi và chiến thắng",
      },
      {
        id: "jasper", name: "Jasper", role: "15 tuổi, anh họ tuổi teen", age: "15 tuổi",
        about: "Anh họ của Rosie việc gì cũng để mai. Câu nào anh cũng đáp tỉnh bơ, nhưng thật ra anh tốt bụng hơn vẻ ngoài.",
        traits: ["thong thả", "hay mỉa", "ra vẻ ngầu"], loves: "ván trượt, ngủ nướng và những câu đối đáp",
      },
      {
        id: "dalton", name: "Mr. Dalton", role: "47 tuổi, thầy giáo của Rosie", age: "47 tuổi",
        about: "Thầy giáo của Rosie hiền và kiên nhẫn, lúc nào cũng đi tìm cặp kính đang nằm trên đầu mình.",
        traits: ["hiền", "kiên nhẫn", "đãng trí"], loves: "một câu hỏi hay và hộp phấn mới",
      },
      {
        id: "dani", name: "Coach Dani", role: "31 tuổi, huấn luyện viên", age: "31 tuổi",
        about: "Huấn luyện viên của khu phố, còi lúc nào cũng sẵn. Thành ngữ nào từ sân bóng hay đường chạy là cô diễn cho xem.",
        traits: ["năng nổ", "thẳng tính", "hay cổ vũ"], loves: "chạy buổi sáng, chơi đồng đội và tiếng còi thật to",
      },
      {
        id: "amara", name: "Dr. Amara", role: "44 tuổi, bác sĩ của khu phố", age: "44 tuổi",
        about: "Bác sĩ mà cả phố tìm đến. Cô nghe trước đã, rồi giải thích một thành ngữ về sức khỏe nhẹ nhàng như lúc cặp nhiệt độ.",
        traits: ["điềm đạm", "chu đáo", "hiểu biết"], loves: "bệnh nhân khỏe mạnh và một tách trà yên tĩnh",
      },
      {
        id: "grace", name: "Officer Grace", role: "35 tuổi, cảnh sát khu phố", age: "35 tuổi",
        about: "Cô thuộc tên từng người trong phố. Ai bị bắt quả tang thì người bắt thường là cô Grace.",
        traits: ["công bằng", "nhanh mắt", "thân thiện"], loves: "phố xá yên ổn và những câu trả lời thật",
      },
      {
        id: "joe", name: "Farmer Joe", role: "61 tuổi, chủ nông trại", age: "61 tuổi",
        about: "Bác Joe trông nông trại bằng đôi tay to và tiếng cười còn to hơn. Chuyện mưa nắng, con vật, câu nói của nhà nông bác đều rành.",
        traits: ["xởi lởi", "thực tế", "hào phóng"], loves: "đàn vật nuôi, trời đẹp và chú ngựa Clover",
      },
      {
        id: "pennington", name: "Mrs. Pennington", role: "63 tuổi, mê buôn chuyện", age: "63 tuổi",
        about: "Bà hàng xóm có mái tóc cao nhất và nhiều tin nhất phố. Có chuyện gì xảy ra là bà đã kể cho ba người rồi.",
        traits: ["hay chuyện", "tò mò", "tốt bụng"], loves: "buôn chuyện, cài áo và chú vẹt Pepper",
      },
      {
        id: "pepper", name: "Pepper", role: "chú vẹt nghe gì nhại nấy", age: "Vẹt của bà Pennington",
        about: "Chú vẹt xám của bà Pennington nghe được gì cũng nhại lại đúng lúc không nên nhại. Khoái nhất là nhại thành ngữ.",
        traits: ["ồn ào", "lém lỉnh", "sáng dạ"], loves: "được chú ý, hạt ngon và nói câu cuối cùng",
      },
      {
        id: "clover", name: "Clover", role: "chú ngựa lùn bướng bỉnh", age: "Ngựa của bác Joe",
        about: "Chú ngựa lùn màu hạt dẻ, bờm xõa che mắt. Thành ngữ nào về ngựa là Clover lóc cóc chạy ra, mà không phải về ngựa chú cũng ra.",
        traits: ["hiền", "bướng", "đáng yêu"], loves: "cà rốt, được chải lông và ngủ trưa",
      },
      {
        id: "nina", name: "Nina", role: "29 tuổi, kế toán cẩn thận", age: "29 tuổi",
        about: "Đồng nghiệp của Claire giữ sổ sách cho công ty và hay lo xa, nên lúc nào cũng có sẵn phương án dự phòng.",
        traits: ["cẩn thận", "ngăn nắp", "hay lo"], loves: "con số khớp sổ và kế hoạch dự phòng",
      },
    ],
    familyUi: { open: "Xem thêm về", traits: "Tính cách", loves: "Thích", says: "Trong truyện", inBook: "Trong Book {b}", count: "{n} thành ngữ", close: "Đóng", prev: "Người trước", next: "Người sau" },
    bookIntro: "Book 1: Everyday Favorites",
    authorsTitle: "Nhóm tác giả",
    authorsSub: "Bốn giảng viên đại học ở Hà Nội, cùng dạy học, làm công cụ học tập và nghiên cứu cách người học tiếp thu.",
    freeTitle: "Học trực tuyến miễn phí",
    freeBody: "Mọi bài học, phim, audio, bài kiểm tra và sách lật trên Limio đều miễn phí. Tạo tài khoản và bắt đầu.",
    paperTitle: "Chỉ trả tiền cho sách giấy",
    paperBody:
      "Nếu bạn thích cầm cuốn sách thật, bản in là phần duy nhất phải trả tiền. Mã QR trong sách mở cùng các phim và bài kiểm tra. Đặt mua sẽ mở sớm.",
    closing: "Sẵn sàng cho thành ngữ đầu tiên chưa?",
    switchTo: "English",
    rosieHi: "Chào bạn, mình là Rosie! Học thành ngữ cùng gia đình mình nhé.",
    rosieAlt: "Rosie ôm cuốn sách, cầm điện thoại đang chiếu phim thành ngữ, chú chó Biscuit ngồi dưới chân",
    rosieTech: { film: "Phim ngắn", scan: "Quét sách", speak: "Nói cùng Rosie", rosie: "Rosie sửa câu", quiz: "Câu đố nhanh" },
    switchLabel: "View this page in English",
    footnote: "English Idioms là một khoá học của Limio.",
  },
};

/** Chọn ngôn ngữ trang từ ?lang=; mặc định tiếng Anh. */
export function resolveIdiomsLang(v: string | string[] | undefined): IdiomsLang {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "vi" ? "vi" : "en";
}
