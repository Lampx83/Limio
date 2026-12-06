/** Chữ của trang giới thiệu khoá English Idioms (/english-idioms). Khoá dạy bằng tiếng Anh nên mặc định "en"; có bản "vi" cho người Việt. */
export type IdiomsLang = "en" | "vi";

export const IDIOMS_SLUG = "english-idioms";
/** Mỗi Book đều đủ ba mươi thành ngữ (năm bài, mỗi bài sáu thành ngữ). */
export const IDIOMS_PER_BOOK = 30;
export const IDIOMS_BOOK_SLOTS = 5;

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
  booksTitle: string;
  booksSub: string;
  bookOpen: string;
  bookSoon: string;
  bookIntro: string;
  stepsTitle: string;
  steps: Array<{ t: string; d: string }>;
  freeTitle: string;
  freeBody: string;
  paperTitle: string;
  paperBody: string;
  closing: string;
  switchTo: string;
  switchLabel: string;
  footnote: string;
}

export const IDIOMS_COPY: Record<IdiomsLang, IdiomsCopy> = {
  en: {
    metaTitle: "English Idioms: learn them with Rosie’s family",
    metaDescription:
      "Thirty idioms in every Book, each with a picture, a short film, audio and a quiz. Read, watch and practise online for free; pay only if you want the printed book.",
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
      { t: "Short films", d: "Rosie’s family act each idiom out in a small story you can watch again and again." },
      { t: "Audio to repeat", d: "Hear each idiom and an example sentence, then say it out loud." },
      { t: "Talk with Rosie", d: "Practise the idioms in a short chat and get gentle corrections." },
      { t: "Quizzes and review", d: "Check what you know, then come back on days 1, 3, 7, 14 and 30." },
      { t: "Pages that come alive", d: "Point your phone at the printed page and the picture plays its film." },
    ],
    booksTitle: "The Books",
    booksSub: "Start with Book 1. The next Books are on the way.",
    bookOpen: "Open now",
    bookSoon: "Coming soon",
    bookIntro: "Book 1: Everyday Favourites",
    stepsTitle: "How it works",
    steps: [
      { t: "Read", d: "Open the flip book online. Each lesson tells you what an idiom means and where it comes from." },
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
    switchLabel: "Xem trang bằng tiếng Việt",
    footnote: "English Idioms is a Limio course.",
  },
  vi: {
    metaTitle: "English Idioms: học thành ngữ tiếng Anh cùng nhà Rosie",
    metaDescription:
      "Mỗi Book có ba mươi thành ngữ, mỗi thành ngữ có tranh, phim ngắn, audio và bài kiểm tra. Đọc, xem và luyện trực tuyến miễn phí; chỉ trả tiền khi bạn muốn có cuốn sách giấy.",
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
      { t: "Phim ngắn", d: "Gia đình Rosie diễn từng thành ngữ trong một câu chuyện nhỏ, xem lại bao nhiêu lần cũng được." },
      { t: "Audio để đọc theo", d: "Nghe thành ngữ và câu ví dụ, rồi nói to lên." },
      { t: "Trò chuyện với Rosie", d: "Luyện các thành ngữ trong một đoạn chat ngắn và được sửa nhẹ nhàng." },
      { t: "Kiểm tra và ôn tập", d: "Kiểm tra điều đã biết, rồi quay lại vào ngày 1, 3, 7, 14 và 30." },
      { t: "Trang sách biết chuyển động", d: "Đưa điện thoại lên trang in, bức tranh sẽ chiếu phim của nó." },
    ],
    booksTitle: "Các Book",
    booksSub: "Bắt đầu với Book 1. Các Book tiếp theo đang được làm.",
    bookOpen: "Mở học ngay",
    bookSoon: "Sắp ra mắt",
    bookIntro: "Book 1: Everyday Favourites",
    stepsTitle: "Học như thế nào",
    steps: [
      { t: "Đọc", d: "Mở sách lật trực tuyến. Mỗi bài cho biết thành ngữ nghĩa là gì và đến từ đâu." },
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
    switchLabel: "View this page in English",
    footnote: "English Idioms là một khoá học của Limio.",
  },
};

/** Chọn ngôn ngữ trang từ ?lang=; mặc định tiếng Anh. */
export function resolveIdiomsLang(v: string | string[] | undefined): IdiomsLang {
  const s = Array.isArray(v) ? v[0] : v;
  return s === "vi" ? "vi" : "en";
}
