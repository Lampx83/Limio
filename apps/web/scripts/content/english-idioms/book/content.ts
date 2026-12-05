/**
 * Đọc nội dung khoá (cùng định dạng en.json đã áp lên web) thành dữ liệu để dàn trang sách in và sách lật.
 * Sách không chép tay chữ nào: sửa bài trên web rồi xuất lại en.json thì sách đổi theo. Thiếu phần nào thì
 * dừng với tên chỗ thiếu — thà không dựng còn hơn in một trang trống.
 */
import { JSDOM } from "jsdom";

type Source = {
  lessons: { title: string; description: string; items: { id: string; payload: { html?: string } }[] }[];
  quizzes: { title: string; questions: { key: string; prompt: string; explanation: string }[] }[];
};

export type Note = { label: string; html: string };
export type Table = { head: string[]; rows: string[][] };
export type Idiom = {
  name: string;
  definition: string;
  register: string;
  examples: string[];
  tip: Note;
  origin: { title: string; paragraphs: string[]; sources: { label: string; url: string }[] };
};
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

function readIdiom(heading: Element, nodes: Element[]): Idiom {
  const name = text(heading).replace(/^\d+\.\s*/, "");
  const paragraphs = nodes.filter((n) => n.tagName === "P");
  const definition = need(paragraphs.find((p) => text(p).startsWith(`${name} —`)), `${name} › nghĩa`);
  const register = need(paragraphs.find((p) => text(p).startsWith("Register:"))?.querySelector("em"), `${name} › sắc thái`);
  const origin = need(nodes.find((n) => n.matches("aside[data-nguon-goc]")), `${name} › nguồn gốc`);
  const [title, ...body] = [...origin.children];
  const sources = need(body.find((p) => text(p).startsWith("Sources:")), `${name} › nguồn`);
  return {
    name,
    definition: text(definition).slice(`${name} —`.length).trim(),
    register: text(register),
    examples: listItems(nodes, "ul", `${name} › ví dụ`),
    tip: note(need(nodes.find((n) => n.matches("aside:not([data-nguon-goc])")), `${name} › mẹo`)),
    origin: {
      title: text(need(title, `${name} › tên nguồn gốc`)).replace(/^[^\p{L}]+/u, ""),
      paragraphs: need(body.filter((p) => p !== sources).map(html), `${name} › câu chuyện`),
      sources: need([...sources.querySelectorAll("a")].map((a) => ({ label: text(a), url: a.getAttribute("href") ?? "" })), `${name} › đường dẫn nguồn`),
    },
  };
}

function readLesson(lesson: Source["lessons"][number]) {
  const { main, find, summary } = lessonParts(lesson, 'data-match="1"');
  const parts = sections(main, "H2");
  const part = (id: string) => need(parts.get(id), `${lesson.title} › ${id}`).nodes;
  const header = find('aria-label="Learning objectives"', "mục tiêu");
  const guess = part("muc-doan-truoc-1-phut");
  const found = [...sections(part("muc-bon-thanh-ngu"), "H3").values()];
  const idioms = need(found.map((s) => readIdiom(s.heading, s.nodes)), "thành ngữ");
  const pictures = found.map((s) => need(one(s.nodes, "video", "video").getAttribute("data-picture"), "tranh của thành ngữ"));
  const items = [...one(guess, "[data-match-items]", "cột thành ngữ").children].map((li) => li.getAttribute("data-key"));
  const sayIt = part("muc-noi-thu-viet-thu");
  const [lead, , after] = guess.filter((n) => n.tagName === "P");
  return {
    pictures,
    lesson: {
      title: lesson.title,
      description: lesson.description,
      objectives: { lead: html(one(header, "section p", "lời mục tiêu")), items: listItems(header, "section ul", "mục tiêu") },
      guess: {
        lead: html(need(lead, "lời đoán trước")),
        after: html(need(after, "lời sau khi đoán")),
        choices: [...one(guess, "[data-match-choices]", "cột nghĩa").children].map((li) => ({
          idiom: items.indexOf(li.getAttribute("data-key")),
          meaning: text(li),
        })),
      },
      idioms,
      review: table(one(part("muc-on-nhanh"), "table", "bảng ôn")),
      sayIt: { challenge: note(one(sayIt, "aside", "thử thách")), sample: html(one(sayIt, "em", "câu mẫu")) },
      summary,
    },
  };
}

function readQuiz(quiz: Source["quizzes"][number], idioms: Idiom[], pictures: string[]) {
  const of = (letter: string) => need(quiz.questions.filter((q) => new RegExp(`-${letter}\\d+$`).test(q.key)), `quiz nhóm ${letter}`);
  const quoted = (q: Source["quizzes"][number]["questions"][number]) => need(q.explanation.match(/“(.+?)”/)?.[1], `${q.key} › đáp án trong giải thích`);
  const index = (q: Source["quizzes"][number]["questions"][number]) => {
    const i = idioms.findIndex((x) => x.name === quoted(q));
    if (i < 0) throw new Error(`${q.key}: đáp án «${quoted(q)}» không phải thành ngữ của bài`);
    return i;
  };
  return {
    title: quiz.title,
    situations: of("s").map((q) => ({ text: need(q.prompt.match(/“(.+)”/)?.[1], `${q.key} › tình huống`), answer: index(q) })),
    pictures: of("p").map((q) => {
      const shown = pictures.findIndex((url) => q.prompt.includes(url));
      if (shown !== index(q)) throw new Error(`${q.key}: tranh và đáp án không khớp`);
      return { answer: shown };
    }),
    fills: of("g").map((q) => ({
      stem: need(q.prompt.split("):")[1]?.trim() || null, `${q.key} › câu điền`),
      answer: need(quoted(q).split(" ").at(-1), `${q.key} › từ cần điền`),
    })),
  };
}

export function readBook(source: Source) {
  const [first, second] = source.lessons;
  const intro = readIntro(need(first, "bài mở đầu"));
  const { lesson, pictures } = readLesson(need(second, "bài 1"));
  return { intro, lesson, quiz: readQuiz(need(source.quizzes[0], "quiz"), lesson.idioms, pictures) };
}
