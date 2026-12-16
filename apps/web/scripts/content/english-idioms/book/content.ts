/**
 * Đọc nội dung khoá (cùng định dạng en.json đã áp lên web) thành dữ liệu để dàn trang sách in và sách lật.
 * Sách không chép tay chữ nào: sửa bài trên web rồi xuất lại en.json thì sách đổi theo. Thiếu phần nào thì
 * dừng với tên chỗ thiếu — thà không dựng còn hơn in một trang trống.
 */
import { JSDOM } from "jsdom";

type Question = { key: string; type: string; prompt: string; explanation: string; options: { label: string; isCorrect: boolean }[] };
type Source = {
  lessons: { title: string; description: string; items: { id: string; payload: { html?: string } }[] }[];
  quizzes: { title: string; questions: Question[] }[];
};

export type Note = { label: string; html: string };
export type Table = { head: string[]; rows: string[][] };
export type Idiom = {
  name: string;
  definition: string;
  register: string;
  examples: string[];
  tip: Note;
  /** Phát âm IPA (dòng <p data-ipa> ngay dưới tên trong bài web); bài chưa chèn thì null. */
  ipa: string | null;
  /** Chỉ có khi đã đọc được nguồn: không có chuyện thì thành ngữ đó không có trang chuyện. */
  origin: Origin | null;
};
/** `history`: thành ngữ có lịch sử kể được (trang «Did you know?»); `words`: không có chuyện rõ, chỉ giải thích hình ảnh trong chữ
 *  (trang «Behind the words»; aside `data-nguon-goc="chu"`). Thầy 08/12/2026: nhiều idiom không hẳn có story behind, dùng cả hai tên. */
export type Origin = { kind: "history" | "words"; title: string; paragraphs: string[]; sources: { label: string; url: string }[];
  /** Địa chỉ tranh của hộp trên bài web (figure[data-nguon-tranh]); hộp chưa có tranh thì null. */
  image: string | null };
export type Book = ReturnType<typeof readBook>;

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) throw new Error(`nội dung thiếu: ${what}`);
  return value;
}

const parse = (html: string) => new JSDOM(`<body>${html}</body>`).window.document.body;
const text = (el: Element) => (el.textContent ?? "").trim();
const html = (el: Element) => el.innerHTML.trim();
const all = (nodes: Element[], selector: string) => nodes.flatMap((n) => (n.matches(selector) ? [n] : [...n.querySelectorAll(selector)]));
const one = (nodes: Element[], selector: string, what: string) => need(all(nodes, selector)[0], what);

/** Gom các phần tử đứng sau mỗi tiêu đề cấp `tag`, khoá là id của tiêu đề. */
function sections(nodes: Element[], tag: "H2" | "H3") {
  const out = new Map<string, { heading: Element; nodes: Element[] }>();
  let current: { heading: Element; nodes: Element[] } | undefined;
  for (const node of nodes) {
    if (node.tagName === tag) out.set(node.id, (current = { heading: node, nodes: [] }));
    else current?.nodes.push(node);
  }
  return out;
}

function note(aside: Element): Note {
  const [label, body] = [...aside.children];
  return { label: text(need(label, "nhãn hộp ghi chú")).replace(/^[^\p{L}]+/u, ""), html: html(need(body, "chữ hộp ghi chú")) };
}

function table(el: Element): Table {
  return {
    head: [...el.querySelectorAll("thead th")].map(html),
    rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map(html)),
  };
}

const listItems = (nodes: Element[], selector: string, what: string) => need([...one(nodes, selector, what).children].map(html), what);

function lessonParts(lesson: Source["lessons"][number], marker: string) {
  const bodies = lesson.items.map((i) => i.payload.html ?? "");
  const find = (needle: string, what: string) => [...parse(need(bodies.find((h) => h.includes(needle)), `${lesson.title} › ${what}`)).children];
  return { main: find(marker, "phần chính"), find, summary: listItems(find('aria-label="Lesson summary"', "tóm tắt"), "ul", "tóm tắt") };
}

function readIntro(lesson: Source["lessons"][number]) {
  const { main, summary } = lessonParts(lesson, "data-nha-rosie");
  const parts = sections(main, "H2");
  const part = (id: string) => need(parts.get(id), `bài mở đầu › ${id}`).nodes;
  const who = part("muc-khoa-hoc-nay-danh-cho-ai");
  const family = part("muc-lam-quen-voi-nha-rosie");
  const examples = part("muc-thanh-ngu-la-gi-va-vi-sao-kho");
  const study = part("muc-cach-hoc-mot-bai-khoang-20-phut");
  const road = part("muc-lo-trinh-va-lich-hoc");
  const using = part("muc-dung-thanh-ngu-cho-dung");
  return {
    title: lesson.title,
    description: lesson.description,
    who: { lead: html(one(who, "p", "đối tượng")), remember: note(one(who, "aside", "hộp ghi nhớ")) },
    family: html(one(family, "p", "lời giới thiệu nhân vật")),
    people: need(
      all(family, "figure").map((f) => {
        const [age, about] = [...f.querySelectorAll("figcaption span")].map(text);
        return { name: text(need(f.querySelector("figcaption strong"), "tên nhân vật")), age: need(age, "tuổi"), about: need(about, "mô tả nhân vật") };
      }),
      "nhân vật",
    ),
    examples: { lead: html(one(examples, "p", "thành ngữ là gì")), ...table(one(examples, "table", "bảng ví dụ")), trap: note(one(examples, "aside", "hộp bẫy")) },
    study: { steps: listItems(study, "ol", "các bước học"), rule: note(one(study, "aside", "quy tắc vàng")) },
    road: { ...table(one(road, "table", "lộ trình")), after: html(one(road, "div ~ p, p", "nhịp học")) },
    using: { items: listItems(using, "ul", "dùng thành ngữ"), sources: note(one(using, "aside", "ghi nguồn")) },
    summary,
  };
}

function readOrigin(aside: Element, name: string): Origin {
  const [title, ...rest] = [...aside.children];
  const body = rest.filter((n) => n.tagName !== "FIGURE");
  const sources = need(body.find((p) => text(p).startsWith("Sources:")), `${name} › nguồn`);
  return {
    kind: aside.getAttribute("data-nguon-goc") === "chu" ? "words" : "history",
    title: text(need(title, `${name} › tên nguồn gốc`)).replace(/^[^\p{L}]+/u, "").replace(/^(Origin|Did you know|Behind the words)\s*[:?]?\s*/i, ""),
    paragraphs: need(body.filter((p) => p !== sources).map(html), `${name} › câu chuyện`),
    sources: need([...sources.querySelectorAll("a")].map((a) => ({ label: text(a), url: a.getAttribute("href") ?? "" })), `${name} › đường dẫn nguồn`),
    image: aside.querySelector("figure img")?.getAttribute("src") ?? null,
  };
}

function readIdiom(heading: Element, nodes: Element[]): Idiom {
  const name = text(heading).replace(/^\d+\.\s*/, "");
  const paragraphs = nodes.filter((n) => n.tagName === "P");
  const definition = need(paragraphs.find((p) => text(p).startsWith(`${name} —`)), `${name} › nghĩa`);
  const register = need(paragraphs.find((p) => text(p).startsWith("Register:"))?.querySelector("em"), `${name} › sắc thái`);
  const origin = nodes.find((n) => n.matches("aside[data-nguon-goc]"));
  return {
    name,
    definition: text(definition).slice(`${name} —`.length).trim(),
    register: text(register),
    examples: listItems(nodes, "ul", `${name} › ví dụ`),
    tip: note(need(nodes.find((n) => n.matches("aside:not([data-nguon-goc])")), `${name} › mẹo`)),
    ipa: nodes.find((n) => n.matches("p[data-ipa]"))?.textContent?.trim() || null,
    origin: origin ? readOrigin(origin, name) : null,
  };
}

function readLesson(lesson: Source["lessons"][number]) {
  const { main, find, summary } = lessonParts(lesson, 'data-match="1"');
  const parts = sections(main, "H2");
  const part = (id: string) => need(parts.get(id), `${lesson.title} › ${id}`).nodes;
  const header = find('aria-label="Lesson goals"', "mục tiêu");
  const guess = part("muc-doan-truoc-1-phut");
  const idioms = need([...sections(part("muc-bon-thanh-ngu"), "H3").values()].map((s) => readIdiom(s.heading, s.nodes)), "thành ngữ");
  const items = [...one(guess, "[data-match-items]", "cột thành ngữ").children].map((li) => li.getAttribute("data-key"));
  const sayIt = find('id="muc-noi-thu-viet-thu"', "nói thử, viết thử");
  const paragraphs = guess.filter((n) => n.tagName === "P");
  return {
    title: lesson.title,
    description: lesson.description,
    objectives: { lead: html(one(header, "section p", "lời mục tiêu")), items: listItems(header, "section ul", "mục tiêu") },
    guess: {
      lead: html(need(paragraphs[0], "lời đoán trước")),
      after: html(need(paragraphs.at(-1), "lời sau khi đoán")),
      choices: [...one(guess, "[data-match-choices]", "cột nghĩa").children].map((li) => ({
        idiom: items.indexOf(li.getAttribute("data-key")),
        meaning: text(li),
      })),
    },
    idioms,
    // bảng ôn trên web là bộ thẻ lật, không có chữ trong HTML: sách dựng bảng từ chính sáu mục thành ngữ
    review: { head: ["Idiom", "Meaning"], rows: idioms.map((i) => [i.name, i.definition]) } satisfies Table,
    sayIt: { challenge: note(one(sayIt, "aside", "thử thách")), sample: html(one(sayIt, "em", "câu mẫu")) },
    summary,
  };
}

const unquote = (s: string) => s.trim().replace(/^["'“‘]\s*/, "").replace(/\s*["'”’]$/, "");
const ENTITIES: Record<string, string> = { quot: '"', apos: "'", "#39": "'", lt: "<", gt: ">", amp: "&" };
// vài câu hỏi cũ lưu nguyên mã HTML trong chữ thường: giải mã để sách không in ra «&quot;»
const decode = (s: string) => s.replace(/&(quot|apos|#39|lt|gt|amp);/g, (_, name: string) => ENTITIES[name]!);

function readQuiz(quiz: Source["quizzes"][number], idioms: Idiom[]) {
  const questions = quiz.questions.map((q) => ({ ...q, prompt: decode(q.prompt) }));
  const of = (letter: string) => need(questions.filter((q) => new RegExp(`-${letter}\\d+$`).test(q.key)), `quiz nhóm ${letter}`);
  const right = (q: Question) => need(q.options.filter((o) => o.isCorrect).map((o) => o.label), `${q.key} › đáp án đúng`);
  const known = (i: number, q: Question, what: string) => {
    if (i < 0) throw new Error(`${q.key}: ${what} không phải thành ngữ của bài`);
    return i;
  };
  return {
    title: quiz.title,
    count: quiz.questions.length,
    situations: of("s").map((q) => ({
      text: need(unquote(q.prompt.replace(/^Situation:\s*/, "").replace(/\s*(—\s*)?Which idiom[^?]*\?\s*$/i, "")) || null, `${q.key} › tình huống`),
      answer: known(idioms.findIndex((x) => x.name === right(q)[0]), q, `đáp án «${right(q)[0]}»`),
    })),
    judgements: of("t").map((q) => {
      const inline = /^Does the sentence\s+["'“‘]([\s\S]+)["'”’]\s+use the idiom/.exec(q.prompt)?.[1];
      const sentence = inline ?? (q.prompt.includes("\n") ? q.prompt.split("\n").slice(1).join(" ") : q.prompt.split("correctly?")[1]);
      return {
        text: need(unquote(sentence ?? "") || null, `${q.key} › câu cần xét`),
        idiom: known(idioms.findIndex((x) => q.prompt.includes(x.name)), q, "câu hỏi"),
        correct: right(q)[0] === "True",
      };
    }),
    fills: of("g").map((q) => {
      const stem = need(q.prompt.split("):")[1]?.trim() || null, `${q.key} › câu điền`);
      const words = stem.split(/\s+/);
      const blank = words.findIndex((w) => w.includes("____"));
      const names = idioms.map((x) => x.name.split(" "));
      const missing = names.find((name) => name.length === words.length && name.every((w, i) => i === blank || w === words[i]))?.[blank];
      // chỗ trống là một chữ chen vào giữa thành ngữ (fall ____ in love): đáp án lấy từ lựa chọn đúng của câu
      const inserted = names.some((name) => name.join(" ") === words.filter((_, i) => i !== blank).join(" "));
      // Book 2 trở đi đề là cả câu văn («He is completely ____ shape.»): đáp án cũng lấy từ lựa chọn đúng
      const sentence = /[.!?]["”’]?$/.test(stem);
      return { stem, answer: need(missing ?? (inserted || sentence ? right(q)[0] : null), `${q.key} › từ cần điền`), accept: right(q) };
    }),
  };
}

type Intro = ReturnType<typeof readIntro>;

function readChapter(current: Source["lessons"][number], quiz: Source["quizzes"][number] | undefined, intro: Intro) {
  const [, number, topic] = need(current.title.match(/^Lesson (\d+) · (.+)$/), `số và chủ đề trong tiêu đề «${current.title}»`);
  const lesson = readLesson(current);
  return { number: Number(number), topic: topic!, intro, lesson, quiz: readQuiz(need(quiz, `quiz của bài ${number}`), lesson.idioms) };
}

/** Sách mẫu một bài: tranh `assets/<n>.webp`, mỗi cụm có phim, mã 500 + số bài. */
export function readBook(source: Source) {
  const [first, second] = source.lessons;
  const intro = readIntro(need(first, "bài mở đầu"));
  const chapter = readChapter(need(second, "bài học"), source.quizzes[0], intro);
  return { ...chapter, code: 500 + chapter.number, pictures: "", films: true, audio: false, ar: false, volume: 0, song: false };
}

export type Volume = ReturnType<typeof readVolume>;

/**
 * Một Book của khoá (bài mở đầu + năm bài). Mã của bài là 600 + số bài (đề cương sau khi xếp bài dễ lên trước),
 * tranh là `assets/<bài>-<thành ngữ>.webp`; bài nào đủ phim (`hasFilm`) thì khung tranh thành khung phim; bài nào đủ tiếng đọc (`hasAudio`) thì trang thành ngữ có nút nghe (bản online).
 */
export function readVolume(source: Source & { volume: { number: number; name: string }; quizzes: { lesson: number }[] }, hasFilm: (code: number) => boolean = () => false, hasAudio: (code: number) => boolean = () => false, hasSong: (volume: number, lesson?: number) => boolean = () => false) {
  const [first, ...rest] = source.lessons;
  const intro = readIntro(need(first, "bài mở đầu"));
  const lessons: Book[] = need(rest, "các bài học").map((current, i) => {
    const chapter = readChapter(current, source.quizzes.find((q) => (q as { lesson?: number }).lesson === i + 1) as Source["quizzes"][number] | undefined, intro);
    // ar: tranh của cụm có tệp nhận diện cho «Ống kính thành ngữ» (hiện chỉ Book 1: ar/book-pictures.json); trang đó in biểu tượng AR
    return { ...chapter, code: 600 + chapter.number, pictures: `${chapter.number}-`, films: hasFilm(600 + chapter.number), audio: hasAudio(600 + chapter.number), ar: source.volume.number === 1,
      // song: đã có video bài hát của Lesson (ảnh chờ phim-song<Book>-l<Lesson>.jpg) thì cuối Lesson có trang «Sing along»
      volume: source.volume.number, song: hasSong(source.volume.number, chapter.number) };
  });
  // song: sách có video bài hát của Book (ảnh chờ phim-song<số Book>.jpg) thì thêm trang «Sing along» (songs.ts)
  return { ...source.volume, intro, lessons, song: hasSong(source.volume.number) };
}
