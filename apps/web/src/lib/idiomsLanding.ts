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

/** Book đã có tranh bìa riêng ở public/brand/idioms/covers/book-<n>.webp (thầy duyệt tranh rồi mới thêm số vào đây). */
export const IDIOMS_COVER_ART: ReadonlySet<number> = new Set<number>([]);

export type IdiomsCollection = { n: number; first: number; last: number; books: Array<{ n: number; name: string }> };
/** Chia các Book thành Collection 5 cuốn; Collection cuối có thể ít hơn (35 Book → 7 bộ 5 cuốn; Book 34–35 thêm 08/12/2026 cho Collection 7 đủ 5 cuốn). */
export function idiomsCollections(titles: readonly string[] = IDIOMS_BOOK_TITLES, size = IDIOMS_COLLECTION_SIZE): IdiomsCollection[] {
  const out: IdiomsCollection[] = [];
  for (let i = 0; i < titles.length; i += size) {
    const books = titles.slice(i, i + size).map((name, k) => ({ n: i + k + 1, name }));
    out.push({ n: out.length + 1, first: books[0]!.n, last: books[books.length - 1]!.n, books });
  }
  return out;
}

/** Trang giới thiệu: bản tiếng Anh ở đường gốc, bản tiếng Việt thêm `?lang=vi`. Mỗi bản là một URL riêng để Google index cả hai. */
export const IDIOMS_LANDING_PATH = "/english-idioms";
export const idiomsLandingPath = (lang: IdiomsLang): string => (lang === "vi" ? `${IDIOMS_LANDING_PATH}?lang=vi` : IDIOMS_LANDING_PATH);
/** hreflang của trang giới thiệu; người dùng ngôn ngữ khác rơi về bản tiếng Anh. */
export const IDIOMS_LANDING_LANGUAGES: Record<string, string> = {
  en: idiomsLandingPath("en"),
  vi: idiomsLandingPath("vi"),
  "x-default": idiomsLandingPath("en"),
};
/** Ảnh chia sẻ (bìa Book 1), dùng cho trang giới thiệu, trang khoá và JSON-LD khi khoá chưa có ảnh bìa. */
export const IDIOMS_SHARE_IMAGE = "/brand/idioms/book1-cover.jpg";

export interface IdiomsCopy {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  heroLead: string;
  heroAccent: string;
  intro: string;
  start: string;
  readBook: string;
  stats: Array<{ n: string; label: string }>;
  insideTitle: string;
  insideSub: string;
  inside: Array<{ t: string; d: string }>;
  /** Chữ của các demo trong mục «Trong một Book có gì»: phim, câu nghe, chat mẫu, quiz đều lấy từ bài easier said than done (602a). */
  demo: {
    pictureCap: string;
    filmCap: string;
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
  bookOpen: string;
  bookSoon: string;
  collection: string;
  tasteTitle: string;
  tasteSub: string;
  taste: Array<{ img: string; idiom: string; mean: string }>;
  familyTitle: string;
  familySub: string;
  family: Array<{ img: string; name: string; role: string }>;
  bookIntro: string;
  stepsTitle: string;
  steps: Array<{ t: string; d: string }>;
  freeTitle: string;
  freeBody: string;
  paperTitle: string;
  paperBody: string;
  closing: string;
  switchTo: string;
  rosieHi: string;
  rosieAlt: string;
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
    stats: [
      { n: "30", label: "idioms in every Book" },
      { n: "5", label: "lessons per Book" },
      { n: "100%", label: "free online" },
    ],
    insideTitle: "What is inside a Book",
    insideSub: "Six ways to meet the same idiom, so you remember it.",
    inside: [
      { t: "A picture for every idiom", d: "A hand-drawn ink-and-watercolour picture that shows the meaning at a glance." },
      { t: "Films and a song", d: "Rosie’s family act each idiom out in a small story. Book 1 ends with a song that brings its idioms back." },
      { t: "Audio to repeat", d: "Hear each idiom and an example sentence, then say it out loud." },
      { t: "Talk with Rosie", d: "Practise the idioms in a short chat and get gentle corrections." },
      { t: "Quizzes and review", d: "Check what you know, then come back on days 1, 3, 7, 14 and 30." },
      { t: "Pages that come alive", d: "Point your phone at the printed page and the picture plays its film." },
    ],
    demo: {
      pictureCap: "A real page from Book 1",
      filmCap: "“Leo’s First Week”, the song at the end of Book 1: nine idioms in three minutes",
      scenes: "More films in Book 1",
      listen: "Listen",
      sayIt: "Now say it out loud",
      chat: [
        { text: "Tell me something that is easier said than done for you!" },
        { me: true, text: "Get up at six is easy said than done." },
        { text: "Nice try! We say: “Getting up at six is easier said than done.” Can you say it again?" },
      ],
      chatNote: "Rosie fixes one small thing at a time.",
      quizQ: "“I’ll just stop eating biscuits.” “Hmm, that’s …”",
      quizRight: "Yes! It sounds easy, but it is hard to do.",
      quizWrong: "Not quite. Try another one.",
      reviewDays: "Review on day",
      arCap: "Hold your phone over a picture with the AR seal and it plays its film.",
      arSteps: ["Scan the code at the front of the book", "Allow the camera", "Point at a picture with the AR seal"],
      arLive: "Playing",
    },
    booksTitle: "The Collections",
    booksSub: "Five Books in every Collection, thirty-five Books in all. Start with Book 1; the next Books are on the way.",
    bookOpen: "Open now",
    bookSoon: "Coming soon",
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
      { img: "rosie", name: "Rosie", role: "7, takes everything literally" },
      { img: "arthur", name: "Grandpa Arthur", role: "72, loves old stories" },
      { img: "claire", name: "Claire", role: "Rosie’s mom" },
      { img: "ben", name: "Ben", role: "runs a bakery café" },
      { img: "oscar", name: "Oscar", role: "9, the curious neighbor" },
      { img: "alfie", name: "Alfie", role: "4, copies everything" },
      { img: "june", name: "Grandma June", role: "gardener, full of sayings" },
      { img: "marmalade", name: "Marmalade", role: "a proud ginger cat" },
    ],
    bookIntro: "Book 1: Everyday Favorites",
    stepsTitle: "How it works",
    steps: [
      { t: "Read and scan", d: "Read the flip book online. In the printed book, hold your phone over a picture with the AR seal and it plays its film." },
      { t: "Watch and say", d: "Play the film, listen to the audio, and repeat it. Then chat with Rosie." },
      { t: "Check", d: "Take the quiz and write your own sentences. Review again after a few days." },
    ],
    freeTitle: "Learn online for free",
    freeBody: "Every lesson, film, audio, quiz and flip book on Limio is free. Create an account and begin.",
    paperTitle: "Pay only for paper",
    paperBody:
      "If you like to hold a real book, the printed edition is the only part you pay for. Its QR codes open the same films and quizzes. Ordering opens soon.",
    closing: "Ready for your first idiom?",
    switchTo: "Tiếng Việt",
    rosieHi: "Hi, I'm Rosie! Come and learn idioms with my family.",
    rosieAlt: "Rosie waving hello",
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
      { t: "Kiểm tra và ôn tập", d: "Kiểm tra điều đã biết, rồi quay lại vào ngày 1, 3, 7, 14 và 30." },
      { t: "Trang sách biết chuyển động", d: "Đưa điện thoại lên trang in, bức tranh sẽ chiếu phim của nó." },
    ],
    demo: {
      pictureCap: "Một trang thật trong Book 1",
      filmCap: "«Leo’s First Week», bài hát cuối Book 1: chín thành ngữ trong ba phút",
      scenes: "Thêm phim trong Book 1",
      listen: "Nghe",
      sayIt: "Giờ bạn nói to lên",
      chat: [
        { text: "Tell me something that is easier said than done for you!" },
        { me: true, text: "Get up at six is easy said than done." },
        { text: "Nice try! We say: “Getting up at six is easier said than done.” Can you say it again?" },
      ],
      chatNote: "Rosie sửa từng lỗi nhỏ một, nhẹ nhàng.",
      quizQ: "“I’ll just stop eating biscuits.” “Hmm, that’s …”",
      quizRight: "Đúng rồi! Nghe thì dễ, làm mới khó.",
      quizWrong: "Chưa đúng. Thử đáp án khác nhé.",
      reviewDays: "Ôn lại vào ngày",
      arCap: "Đưa điện thoại lên tranh có dấu AR, tranh sẽ chiếu phim của nó.",
      arSteps: ["Quét mã ở đầu sách", "Cho phép dùng camera", "Hướng vào tranh có dấu AR"],
      arLive: "Đang chiếu",
    },
    booksTitle: "Các Bộ sách",
    booksSub: "Mỗi Bộ năm Book, tất cả ba mươi lăm Book. Bắt đầu với Book 1; các Book tiếp theo đang được làm.",
    bookOpen: "Mở học ngay",
    bookSoon: "Sắp ra mắt",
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
      { img: "rosie", name: "Rosie", role: "7 tuổi, hiểu mọi thứ theo nghĩa đen" },
      { img: "arthur", name: "Grandpa Arthur", role: "72 tuổi, mê kể chuyện xưa" },
      { img: "claire", name: "Claire", role: "mẹ của Rosie" },
      { img: "ben", name: "Ben", role: "chủ tiệm bánh và cà phê" },
      { img: "oscar", name: "Oscar", role: "9 tuổi, cậu hàng xóm tò mò" },
      { img: "alfie", name: "Alfie", role: "4 tuổi, bắt chước mọi thứ" },
      { img: "june", name: "Grandma June", role: "làm vườn, hay nói tục ngữ" },
      { img: "marmalade", name: "Marmalade", role: "cô mèo vàng kiêu kỳ" },
    ],
    bookIntro: "Book 1: Everyday Favorites",
    stepsTitle: "Học như thế nào",
    steps: [
      { t: "Đọc và quét", d: "Đọc sách lật trực tuyến. Với sách giấy, giơ điện thoại lên tranh có dấu AR là tranh chạy thành phim." },
      { t: "Xem và nói", d: "Xem phim, nghe audio và đọc theo. Rồi trò chuyện với Rosie." },
      { t: "Kiểm tra", d: "Làm bài kiểm tra và tự viết câu. Ôn lại sau vài ngày." },
    ],
    freeTitle: "Học trực tuyến miễn phí",
    freeBody: "Mọi bài học, phim, audio, bài kiểm tra và sách lật trên Limio đều miễn phí. Tạo tài khoản và bắt đầu.",
    paperTitle: "Chỉ trả tiền cho sách giấy",
    paperBody:
      "Nếu bạn thích cầm cuốn sách thật, bản in là phần duy nhất phải trả tiền. Mã QR trong sách mở cùng các phim và bài kiểm tra. Đặt mua sẽ mở sớm.",
    closing: "Sẵn sàng cho thành ngữ đầu tiên chưa?",
    switchTo: "English",
    rosieHi: "Chào bạn, mình là Rosie! Học thành ngữ cùng gia đình mình nhé.",
    rosieAlt: "Rosie vẫy tay chào",
    switchLabel: "View this page in English",
    footnote: "English Idioms là một khoá học của Limio.",
  },
};

/** Chọn ngôn ngữ trang từ ?lang=; mặc định tiếng Anh. */
export function resolveIdiomsLang(v: string | string[] | undefined): IdiomsLang {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "vi" ? "vi" : "en";
}
