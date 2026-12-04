/**
 * Dàn trang sách mẫu (bài mở đầu + Bài 1): 24 trang khổ 190,5 × 235 mm, tràn lề 3 mm. Chữ lấy từ readBook();
 * ở đây chỉ có chữ của riêng cuốn sách (hướng dẫn quét mã, mục lục, bìa). Cùng một HTML dùng cho bản PDF đi in
 * và cho ảnh trang của sách lật: phần tử mang data-video / data-quiz trở thành vùng bấm được.
 */
import type { Book, Idiom, Table } from "./content";

export type Qr = (code: string) => string;

/** Khung phim không chữ: [nghĩa đen, nghĩa thật], đã chọn bằng mắt. */
const STILLS: [string, string][] = [
  ["bai001a-lit-0096", "bai001a-mean-0048"],
  ["bai001b-lit-0096", "bai001b-mean-0096"],
  ["bai001c-lit-0096", "bai001c-mean-0048"],
  ["bai001d-lit-0048", "bai001d-mean-0096"],
];
const FILMS = ["bai001a", "bai001b", "bai001c", "bai001d"];
const FILM_CODES = ["ei1a", "ei1b", "ei1c", "ei1d"];
const FACES = ["rosie", "arthur", "claire", "ben", "leo", "harper", "pike", "biscuit"];
const LETTERS = "ABCD";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const joined = (s: string) => s.replace(/\s+·\s+/g, ", ");

/** Tô đậm thành ngữ trong câu, nhận cả đại từ thay cho one's và dạng số nhiều. */
export function markIdiom(sentence: string, name: string): string {
  const words = name.split(" ").map((w) => (w === "one's" ? "(?:my|your|his|her|its|our|their|one's|\\w+'s)" : w));
  return sentence.replace(new RegExp(`\\b${words.join("\\s+")}(?:es|s)?\\b`, "gi"), "<mark>$&</mark>");
}

function qrBlock(qr: Qr, code: string, title: string, line: string, hot: string, extra = "") {
  return `<div class="qr ${extra}" ${hot}><div class="qr-code">${qr(code)}</div><div class="qr-text"><strong>${title}</strong><span>${line}</span><span class="qr-url">limio.vn/q/${code}</span></div></div>`;
}

function table(t: Table, cls = "") {
  return `<table class="${cls}"><thead><tr>${t.head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${t.rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

const box = (label: string, inner: string, cls = "") => `<aside class="box ${cls}"><h4>${label}</h4><div>${inner}</div></aside>`;
const ruled = (n: number) => `<div class="ruled">${"<i></i>".repeat(n)}</div>`;

/** Hoạ tiết bìa lót: bánh quy, quả táo, miếng phô mai, củ khoai, vẽ bằng nét. */
function endpaper() {
  const cookie = `<path d="M9 1A9 9 0 1 1 1-9Q.6-6 3.4-5.2 3.200-2.200 6.200-2 6.400 1 9 1Z"/><path class="f" d="M-5-4l2.4-.6.4 2-2.2.8ZM1 2l2.2.2-.6 2.2-1.8-.8ZM-4 3l1.8.6-1 1.8-1.4-1ZM-1-1.5l1.4.2-.5 1.3Z"/>`;
  const apple = `<path d="M0-5C3-8 10-7 9 1 8 8 4 11 0 8-4 11-8 8-9 1-10-7-3-8 0-5Z"/><path d="M0-5Q0-9 3-11M1-8Q5-10 7-8 4-5 1-8Z"/>`;
  const cheese = `<path d="M-11 7V-1L6-8 11 0V7ZM-11-1 11 0"/><ellipse cx="-5" cy="3.5" rx="2" ry="1.8"/><ellipse cx="4.5" cy="3" rx="1.3" ry="1.2"/><ellipse cx="3" cy="-3" rx="1.8" ry=".8"/><path d="M-1 7a2 2 0 0 1 4 0"/>`;
  const potato = `<path d="M-11 1C-11-5-6-7-1-5 3-3.500 6-7 9.500-4 12.500-1 11 5 6 6.500 2 8-3 6.500-6 7.500-9.500 8.500-11 5-11 1Z"/><path d="M-7-1q1.400-1.400 2.800 0M1 2q1.400-1.400 2.800 0M5-2q1-1 2 0M-3 4h.1M3-1h.1"/>`;
  const at = (x: number, y: number, r: number, shape: string) => `<g transform="translate(${x} ${y}) rotate(${r})">${shape}</g>`;
  return `<svg class="endpaper" width="100%" height="100%"><defs><pattern id="motifs" width="64" height="64" patternUnits="userSpaceOnUse" patternTransform="scale(2.7)">${
    at(16, 16, -12, cookie) + at(48, 16, 8, apple) + at(16, 48, 6, cheese) + at(48, 48, -18, potato)
  }</pattern></defs><rect width="100%" height="100%" fill="url(#motifs)"/></svg>`;
}

type Page = { cls?: string; art?: string; body?: string; folio?: string | false };

function cover(book: Book): Page {
  return {
    cls: "teal cover",
    folio: false,
    art: `<div class="cover-title"><h1>English Idioms</h1><p>Four phrases, four films, and the stories behind them</p></div>
      <div class="cover-arch"><img src="assets/1.webp" alt=""></div>
      <div class="cover-foot"><p>${esc(book.lesson.title.split(/\s+[·—]\s+/).pop()!)}</p><span>Limio</span><span>Sample edition</span></div>`,
  };
}

function titlePage(): Page {
  return {
    cls: "title-page",
    folio: false,
    body: `<h1>English Idioms</h1><p class="sub">Learn them with Rosie’s family</p>
      <img class="wash" src="assets/2.webp" alt="">
      <p class="what">A sample: the opening chapter and Lesson 1</p><p class="who">Limio</p>`,
  };
}

function guidePage(book: Book, qr: Qr): Page {
  const contents: [string, number, boolean?][] = [
    ["Who this course is for", 5],
    ["Meet Rosie’s family", 6],
    ["How to study a lesson", 8],
    ["Using idioms well", 9],
    ["Lesson 1: Food words that describe people", 10],
    ...book.lesson.idioms.map((i, n): [string, number, boolean] => [i.name, 12 + 2 * n, true]),
    ["Quick review", 20],
    ["Practice", 21],
    ["Your sentences, and our sources", 23],
  ];
  return {
    body: `<h2>This book talks to your phone</h2>
      <p>Point your phone camera at a square code. It opens the matching film or exercise on limio.vn. The first time, you will be asked to sign in.</p>
      ${qrBlock(qr, "ei", "The whole course", "Every lesson, film and quiz online.", "", "big")}
      <h3>Contents</h3>
      <ol class="contents">${contents.map(([t, p, sub]) => `<li class="${sub ? "sub" : ""}"><span>${esc(t)}</span><i></i><b>${p}</b></li>`).join("")}</ol>`,
  };
}

function whoPage({ intro }: Book): Page {
  return {
    cls: "dense",
    body: `<h2>Who this course is for</h2><p>${intro.who.lead}</p>
      ${box(intro.who.remember.label, intro.who.remember.html.replace(/<strong>(.*?)<\/strong>/, "<p><strong>$1</strong></p>"))}
      <h2>What an idiom is, and why it’s hard</h2><p>${intro.examples.lead}</p>
      ${table(intro.examples)}
      ${box(intro.examples.trap.label, intro.examples.trap.html, "warm")}`,
  };
}

function faces(book: Book, from: number) {
  return `<div class="faces">${book.intro.people
    .slice(from, from + 4)
    .map(
      (p, i) =>
        `<figure><div class="arch"><img src="assets/${FACES[from + i]}.jpg" alt=""></div><figcaption><strong>${esc(p.name)}</strong><em>${esc(p.age)}</em><span>${esc(p.about)}</span></figcaption></figure>`,
    )
    .join("")}</div>`;
}

function familyPages(book: Book): Page[] {
  const lead = book.intro.family.replace(/\s*Eight faces you meet in Lesson 1:?/, "");
  const cut = lead.indexOf(". ") + 1;
  return [
    { cls: "family", body: `<h2>Meet Rosie’s family</h2><p class="intro-line">${lead.slice(0, cut)}</p>${faces(book, 0)}` },
    { cls: "family", body: `<p class="intro-line lower">${lead.slice(cut).trim()}</p>${faces(book, 4)}` },
  ];
}

function studyPage({ intro }: Book, qr: Qr): Page {
  return {
    body: `<h2>How to study a lesson</h2><p class="lede">About twenty minutes, in this order.</p>
      <ol class="steps">${intro.study.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
      <blockquote>${intro.study.rule.html.replace(/<strong>(.*?)<\/strong>\s*/, "<cite>$1</cite>")}</blockquote>
      ${qrBlock(qr, "ei0", "This chapter online", "Read it again on limio.vn, with Rosie’s family.", "", "foot")}`,
  };
}

function usingPage({ intro }: Book): Page {
  return {
    body: `<h2>Using idioms well</h2><ul class="advice">${intro.using.items.map((s) => `<li>${s}</li>`).join("")}</ul>
      <h2>The road ahead</h2>${table(intro.road)}<p>${intro.road.after}</p>
      <div class="fine">${intro.using.sources.html.replace(/<strong>(.*?)<\/strong>\s*/, "<strong>$1.</strong> ")}</div>`,
  };
}

function openerPage({ lesson }: Book): Page {
  return {
    cls: "teal opener",
    folio: false,
    art: `<div class="opener-head"><p>Lesson 1</p><h1>Food words that describe people</h1></div>
      <div class="opener-grid">${[1, 2, 3, 4].map((n) => `<div class="arch"><img src="assets/${n}.webp" alt=""></div>`).join("")}</div>
      <div class="opener-facts"><span>20 minutes</span><span>${lesson.idioms.length} idioms</span><span>13 questions</span></div>`,
  };
}

function guessPage({ lesson }: Book, qr: Qr): Page {
  const rows = lesson.idioms
    .map((idiom, i) => `<div class="match-row"><strong>${idiom.name}</strong><i></i><i></i><span><b>${LETTERS[i]}</b>${esc(lesson.guess.choices[i]!.meaning)}</span></div>`)
    .join("");
  return {
    body: `<h2>Guess first</h2><p>Four phrases that use food to talk about people. Before any explanation, draw a line from each phrase to the meaning you think fits. A wrong guess is fine.</p>
      <div class="match">${rows}</div>
      <p class="small">${lesson.guess.after}</p>
      <h3>After this lesson you can</h3><ul class="goals">${lesson.objectives.items.map((s) => `<li>${s}</li>`).join("")}</ul>
      ${qrBlock(qr, "ei1", "Watch the intro film", "Four pictures, four phrases, no answers yet.", `data-video="intro"`, "foot")}`,
  };
}

function idiomPages(idiom: Idiom, n: number, qr: Qr): Page[] {
  const [literal, meaning] = STILLS[n]!;
  const film = FILMS[n]!;
  return [
    {
      cls: "spread-art",
      folio: false,
      art: `<figure class="still top" data-video="${film}"><img src="assets/${literal}.jpg" alt=""></figure>
        <p class="reading top">What it sounds like</p>
        <div class="headword"><h1 class="${idiom.name.length > 16 ? "long" : ""}">${idiom.name}</h1><p>${esc(idiom.definition)}</p></div>
        <p class="reading bottom">What it means</p>
        <figure class="still bottom" data-video="${film}"><img src="assets/${meaning}.jpg" alt=""></figure>`,
    },
    {
      cls: `idiom-text${idiom.origin.paragraphs.join("").length > 560 ? " long-story" : ""}`,
      body: `<p class="register">${esc(joined(idiom.register))}</p>
        <ul class="examples">${idiom.examples.map((e) => `<li>${markIdiom(e, idiom.name)}</li>`).join("")}</ul>
        ${box(idiom.tip.label, idiom.tip.html)}
        <div class="story"><h3>The story behind it</h3><p class="story-title">${esc(idiom.origin.title.replace(/^Origin:\s*/i, "").replace(/^./, (c) => c.toUpperCase()))}</p>${idiom.origin.paragraphs.map((p) => `<p>${p}</p>`).join("")}
          <p class="fine">Sources: ${idiom.origin.sources.map((s) => esc(s.label)).join("; ")}. Links on page 23.</p></div>
        <div class="own"><p>Your own sentence with it</p><div></div></div>
        ${qrBlock(qr, FILM_CODES[n]!, "Watch the film", "Hear it, then say it with Rosie’s family.", `data-video="${film}"`, "foot")}`,
    },
  ];
}

function reviewPage({ lesson }: Book): Page {
  return {
    body: `<h2>Quick review</h2>${table(lesson.review, "review")}
      <h2>Say it, write it</h2>${box(lesson.sayIt.challenge.label, lesson.sayIt.challenge.html, "warm")}
      ${ruled(7)}
      <p class="sample"><span>When you have written yours, compare:</span> <em>${lesson.sayIt.sample}</em></p>`,
  };
}

function situationsPage({ lesson, quiz }: Book): Page {
  return {
    body: `<h2>Practice</h2><p class="bank">${lesson.idioms.map((i) => `<span>${i.name}</span>`).join("")}</p>
      <h3>Which idiom fits best?</h3>
      <ol class="situations">${quiz.situations.map((s) => `<li><p>${esc(s.text)}</p>${ruled(1)}</li>`).join("")}</ol>`,
  };
}

function picturePage({ lesson, quiz }: Book, qr: Qr): Page {
  const s = quiz.situations.length;
  const p = quiz.pictures.length;
  const names = (list: { answer: number }[], start: number) => list.map((x, i) => `${start + i} ${lesson.idioms[x.answer]!.name}`).join("; ");
  const guess = lesson.idioms.map((i, n) => `${i.name}: ${LETTERS[lesson.guess.choices.findIndex((c) => c.idiom === n)]}`).join("; ");
  return {
    body: `<h3>Name the picture</h3>
      <ol class="pictures" start="${s + 1}">${quiz.pictures.map((x, i) => `<li><img src="assets/${x.answer + 1}.webp" alt=""><b>${s + 1 + i}</b>${ruled(1)}</li>`).join("")}</ol>
      <h3>Complete the idiom with one word</h3>
      <ol class="fills" start="${s + p + 1}">${quiz.fills.map((f, i) => `<li><b>${s + p + 1 + i}</b>${esc(f.stem).replace("____", '<u></u>')}</li>`).join("")}</ol>
      ${qrBlock(qr, "ei1q", "Take the quiz online", "13 questions, with answers and explanations straight away.", `data-quiz="1"`)}
      <div class="answers"><p><b>Guess first (page 11).</b> ${guess}.</p><p><b>Answers.</b> ${names(quiz.situations, 1)}; ${names(quiz.pictures, s + 1)}; ${quiz.fills.map((f, i) => `${s + p + 1 + i} ${f.answer}`).join("; ")}.</p></div>`,
  };
}

function notesPage({ lesson }: Book): Page {
  return {
    body: `<h3>Your sentences</h3>${ruled(8)}
      <h3>Where the stories come from</h3>
      <dl class="sources">${lesson.idioms.map((i) => `<dt>${i.name}</dt>${i.origin.sources.map((s) => `<dd>${esc(s.label)}<span>${esc(s.url)}</span></dd>`).join("")}`).join("")}</dl>
      <p class="fine colophon">The films and drawings in this book were made with AI image and video tools and chosen by Limio. Set in Libre Caslon and Source Sans.</p>`,
  };
}

function backCover(qr: Qr): Page {
  return {
    cls: "teal back",
    folio: false,
    art: `<div class="back-text"><h2>Some phrases mean more than their words.</h2>
      <p>A cookie that is clever. A cheese that runs the company. Guess what each idiom means, watch Rosie’s family act it out, read where it came from, then use it yourself.</p></div>
      <div class="back-faces">${["rosie", "arthur", "biscuit"].map((f) => `<div class="arch"><img src="assets/${f}.jpg" alt=""></div>`).join("")}</div>
      ${qrBlock(qr, "ei", "Learn with us on Limio", "limio.vn", "", "back-qr")}`,
  };
}

export function renderBook(book: Book, qr: Qr): string {
  const pages: Page[] = [
    cover(book),
    { cls: "teal", folio: false, art: endpaper() },
    titlePage(),
    guidePage(book, qr),
    whoPage(book),
    ...familyPages(book),
    studyPage(book, qr),
    usingPage(book),
    openerPage(book),
    guessPage(book, qr),
    ...book.lesson.idioms.flatMap((idiom, n) => idiomPages(idiom, n, qr)),
    reviewPage(book),
    situationsPage(book),
    picturePage(book, qr),
    notesPage(book),
    backCover(qr),
  ];
  const sections = pages.map((page, i) => {
    const n = i + 1;
    const folio = page.folio === false ? "" : `<footer class="folio"><b>${n}</b><span>${n < 10 ? "English Idioms" : "Lesson 1"}</span></footer>`;
    return `<section class="page ${n % 2 ? "right" : "left"} ${page.cls ?? ""}" data-page="${n}">${page.art ?? ""}${page.body ? `<div class="body">${page.body}</div>` : ""}${folio}</section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>English Idioms, sample edition</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=block" rel="stylesheet">
<link rel="stylesheet" href="book.css"></head><body>
${sections.join("\n")}
</body></html>`;
}
