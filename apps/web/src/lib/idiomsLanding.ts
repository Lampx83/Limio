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
/**
 * Một người trong mục «Meet Rosie's family». `about`, `traits`, `loves` là tiểu sử nhân vật, viết bám bảng nhân vật của khoá
 * (cast12.ts, nha-rosie.json) và những gì họ làm trong phim Book 1 (film/book1.py); thầy 08/12/2026: «bấm vào thì xem được chi tiết
 * hơn về nhân vật, tiểu sử, tính cách». Phim và câu nói lấy ở IDIOMS_FAMILY_BOOK1, không dịch.
 */
export type IdiomsFamilyMember = { img: string; name: string; role: string; age: string; about: string; traits: string[]; loves: string };

/**
 * Nhân vật có mặt trong những phim nào của Book 1 và một câu thật họ nói trong phim (đếm từ film/book1.py ngày 08/12/2026:
 * người có trong khung cảnh; câu là câu thoại có chứa thành ngữ của phim, đúng giọng nhân vật). Alfie và Marmalade không có câu.
 */
export const IDIOMS_FAMILY_BOOK1: Record<string, { films: string[]; line?: string }> = {
  rosie: {
    films: ["practice makes perfect", "take it easy", "a piece of cake", "get a move on", "easier said than done", "hit the nail on the head", "get the picture",
      "don’t judge a book by its cover", "learn by heart", "love at first sight", "break the ice", "break someone’s heart", "fall in love", "none of someone’s business",
      "don’t get your hopes up", "wait and see", "sleep on it", "plan of action", "go with the flow", "make up one’s mind", "scared to death", "peace of mind",
      "the last straw", "lose one’s temper"],
    line: "Try again, Daddy. Practice makes perfect!",
  },
  arthur: {
    films: ["get a move on", "don’t judge a book by its cover", "miss the point", "learn by heart", "long time no see", "don’t get your hopes up", "plan of action", "green with envy"],
    line: "Don’t judge a book by its cover, Rosie.",
  },
  claire: { films: ["couch potato", "don’t cry over spilled milk"], line: "Don’t cry over spilled milk, Alfie." },
  ben: { films: ["practice makes perfect", "couch potato", "hit the nail on the head", "break the ice"], line: "You hit the nail on the head, Rosie!" },
  oscar: { films: ["lend a hand", "a piece of cake", "get the picture", "make up one’s mind"], line: "Grandma, I’ll lend a hand with the bread!" },
  alfie: { films: ["break someone’s heart", "don’t cry over spilled milk"] },
  june: { films: ["lend a hand", "long time no see", "peace of mind"], line: "Ah, peace of mind. Nothing to worry about." },
  marmalade: { films: ["go with the flow", "don’t cry over spilled milk"] },
};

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
  family: IdiomsFamilyMember[];
  /** Nhãn của khung chi tiết nhân vật (bấm vào chân dung). */
  familyUi: { open: string; /** «{n}» là số phim. */ traits: string; loves: string; says: string; inBook: string; films: string; close: string; prev: string; next: string };
  bookIntro: string;
  stepsTitle: string;
  steps: Array<{ t: string; d: string }>;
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
      {
        img: "rosie", name: "Rosie", role: "7, takes everything literally", age: "Age 7",
        about: "Rosie hears every idiom word for word. Say “break the ice” and she goes looking for ice. Her mix-ups open most of the films, and they are what help you remember the real meaning.",
        traits: ["curious", "honest", "quick to laugh"], loves: "puzzles, pancakes and Grandpa’s stories",
      },
      {
        img: "arthur", name: "Grandpa Arthur", role: "72, loves old stories", age: "Age 72",
        about: "Rosie’s grandfather has a story for everything and never takes off his flat cap. He practices the violin far more than his dog Biscuit would like.",
        traits: ["patient", "playful", "wise"], loves: "old stories, chess and his telescope",
      },
      {
        img: "claire", name: "Claire", role: "Rosie’s mom", age: "Age 38",
        about: "Rosie’s mom is a team leader at work and the calm one at home. Spilled milk or burnt cake, she helps everyone move on. Marmalade the cat is hers.",
        traits: ["calm", "organized", "kind"], loves: "a good plan and a quiet sofa, when Marmalade allows it",
      },
      {
        img: "ben", name: "Ben", role: "runs a bakery café", age: "Age 40",
        about: "Rosie’s dad runs a bakery café. He cheers everyone on, flips pancakes for the family, and believes a plate of cookies can break the ice with anyone.",
        traits: ["cheerful", "warm", "encouraging"], loves: "pancakes, cookies and a busy café",
      },
      {
        img: "oscar", name: "Oscar", role: "9, the curious neighbor", age: "Age 9",
        about: "The boy next door wears round glasses, asks how everything works, and always has a new trick to show Rosie.",
        traits: ["curious", "clever", "adventurous"], loves: "experiments, puzzles and Grandma June’s bread",
      },
      {
        img: "alfie", name: "Alfie", role: "4, copies everything", age: "Age 4",
        about: "Rosie’s little brother copies whatever the others do. He wears his green dinosaur suit nearly every day and takes his wooden spoon everywhere.",
        traits: ["playful", "cheeky", "loving"], loves: "his dinosaur suit, his wooden spoon and his big sister",
      },
      {
        img: "june", name: "Grandma June", role: "gardener, full of sayings", age: "Age 69",
        about: "Rosie’s grandmother keeps the garden, bakes bread, and has an old saying for every moment. She is always glad to lend a hand.",
        traits: ["gentle", "wise", "generous"], loves: "her garden, fresh bread and tea with friends",
      },
      {
        img: "marmalade", name: "Marmalade", role: "a proud ginger cat", age: "Claire’s cat",
        about: "A proud ginger cat who is sure the sofa belongs to her. She goes with the flow, as long as the flow ends in a sunny spot.",
        traits: ["proud", "lazy", "secretly sweet"], loves: "the sofa, sunny windows and being admired",
      },
    ],
    familyUi: { open: "More about", traits: "Personality", loves: "Loves", says: "In the films", inBook: "In Book 1", films: "{n} films", close: "Close", prev: "Previous", next: "Next" },
    bookIntro: "Book 1: Everyday Favorites",
    stepsTitle: "How it works",
    steps: [
      { t: "Read and scan", d: "Read the flip book online. In the printed book, hold your phone over a picture with the AR seal and it plays its film." },
      { t: "Watch and say", d: "Play the film, listen to the audio, and repeat it. Then chat with Rosie." },
      { t: "Check", d: "Take the quiz and write your own sentences. Review again after a few days." },
    ],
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
      {
        img: "rosie", name: "Rosie", role: "7 tuổi, hiểu mọi thứ theo nghĩa đen", age: "7 tuổi",
        about: "Rosie nghe thành ngữ nào cũng hiểu từng chữ. Nghe “break the ice” là em đi tìm đá. Những lần hiểu nhầm của em mở đầu phần lớn các phim, và chính chúng giúp bạn nhớ nghĩa thật.",
        traits: ["tò mò", "thật thà", "hay cười"], loves: "xếp hình, bánh kếp và chuyện ông kể",
      },
      {
        img: "arthur", name: "Grandpa Arthur", role: "72 tuổi, mê kể chuyện xưa", age: "72 tuổi",
        about: "Ông của Rosie chuyện gì cũng có một câu chuyện xưa để kể, và chẳng bao giờ bỏ chiếc mũ nồi. Ông tập violin nhiều hơn hẳn mức chú chó Biscuit chịu nổi.",
        traits: ["kiên nhẫn", "vui tính", "thông thái"], loves: "chuyện xưa, cờ vua và chiếc kính thiên văn",
      },
      {
        img: "claire", name: "Claire", role: "mẹ của Rosie", age: "38 tuổi",
        about: "Mẹ Rosie là trưởng nhóm ở công ty và là người bình tĩnh nhất nhà. Sữa đổ hay bánh cháy, mẹ đều giúp cả nhà cho qua. Cô mèo Marmalade là của mẹ.",
        traits: ["điềm tĩnh", "ngăn nắp", "tốt bụng"], loves: "một kế hoạch rõ ràng và chiếc sofa yên tĩnh, khi Marmalade chịu nhường",
      },
      {
        img: "ben", name: "Ben", role: "chủ tiệm bánh và cà phê", age: "40 tuổi",
        about: "Bố Rosie mở một tiệm bánh kiêm cà phê. Bố hay cổ vũ mọi người, lật bánh kếp cho cả nhà, và tin rằng một đĩa bánh quy làm quen được với bất kỳ ai.",
        traits: ["vui vẻ", "ấm áp", "hay động viên"], loves: "bánh kếp, bánh quy và tiệm đông khách",
      },
      {
        img: "oscar", name: "Oscar", role: "9 tuổi, cậu hàng xóm tò mò", age: "9 tuổi",
        about: "Cậu bé nhà bên đeo kính tròn, cái gì cũng hỏi vì sao, và lúc nào cũng có trò mới để khoe Rosie.",
        traits: ["tò mò", "lanh lợi", "thích phiêu lưu"], loves: "thí nghiệm, xếp hình và bánh mì của bà June",
      },
      {
        img: "alfie", name: "Alfie", role: "4 tuổi, bắt chước mọi thứ", age: "4 tuổi",
        about: "Em trai Rosie ai làm gì cũng bắt chước theo. Em mặc bộ đồ khủng long xanh gần như ngày nào cũng mặc, và đi đâu cũng mang theo chiếc thìa gỗ.",
        traits: ["ham chơi", "tinh nghịch", "tình cảm"], loves: "bộ đồ khủng long, chiếc thìa gỗ và chị gái",
      },
      {
        img: "june", name: "Grandma June", role: "làm vườn, hay nói tục ngữ", age: "69 tuổi",
        about: "Bà của Rosie chăm khu vườn, nướng bánh mì, và lúc nào cũng có một câu tục ngữ hợp chuyện. Bà luôn sẵn lòng giúp một tay.",
        traits: ["hiền hậu", "thông thái", "hào phóng"], loves: "khu vườn, bánh mì mới nướng và uống trà cùng bạn bè",
      },
      {
        img: "marmalade", name: "Marmalade", role: "cô mèo vàng kiêu kỳ", age: "Mèo của Claire",
        about: "Cô mèo vàng kiêu kỳ, tin chắc chiếc sofa là của mình. Cô sẵn lòng “go with the flow”, miễn là dòng chảy dừng ở chỗ có nắng.",
        traits: ["kiêu kỳ", "lười biếng", "ngọt ngào ngầm"], loves: "chiếc sofa, cửa sổ đầy nắng và được khen",
      },
    ],
    familyUi: { open: "Xem thêm về", traits: "Tính cách", loves: "Thích", says: "Trong phim", inBook: "Trong Book 1", films: "{n} phim", close: "Đóng", prev: "Người trước", next: "Người sau" },
    bookIntro: "Book 1: Everyday Favorites",
    stepsTitle: "Học như thế nào",
    steps: [
      { t: "Đọc và quét", d: "Đọc sách lật trực tuyến. Với sách giấy, giơ điện thoại lên tranh có dấu AR là tranh chạy thành phim." },
      { t: "Xem và nói", d: "Xem phim, nghe audio và đọc theo. Rồi trò chuyện với Rosie." },
      { t: "Kiểm tra", d: "Làm bài kiểm tra và tự viết câu. Ôn lại sau vài ngày." },
    ],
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
