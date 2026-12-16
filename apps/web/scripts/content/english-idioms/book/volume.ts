/**
 * Dàn trang một Book của khoá (bài mở đầu + năm bài, ba mươi thành ngữ): phần đầu sách, năm chương dùng lại
 * trang của layout.ts, rồi bức tường tranh để tự kiểm và các trang nguồn. Trang nào cũng có hình (thầy, 05/12).
 */
import type { Book, Volume } from "./content";
import type { Has, Page, Qr } from "./layout";
import {
  box, esc, familyPages, fillsPage, fleuron, frontisPage, guessPage, headpiece, idiomPages, judgementsPage, numbered, varyArt,
  AR_MARK, CORNERS, toneOf, openerPage, pageOf, pictureOf, plate, qrBlock, readerData, readingOf, renderPages, reviewPage, ruled, sentencePages, summaryPage,
  situationsPage, sourceCell, spot, studyPage, talkPages, usingPage, wallpaper, whoPage,
} from "./layout";
import { LESSON_SONGS, SONGS, lessonSongCode, lessonSongId, songCode, songId, songIdioms, type Song } from "./songs";

const DAYS = [1, 3, 7, 14, 30];
/** Mã chỗ viết của phần không thuộc bài nào. */
const own = (volume: Volume, tail: string) => `l${600 + (volume.number - 1) * 5}.${tail}`;
const bookName = (volume: Volume) => `Book ${volume.number}`;
const idiomMark = (lesson: Book, k: number) => `idiom-${lesson.number}-${k + 1}`;

/** Số sắc vải bìa (khai ở book.css: .cloth1 … .cloth5); Book thứ sáu trở đi quay vòng lại. */
export const COVER_CLOTHS = 5;

/** Nền bìa: nằm ở src/lib/idiomsCover.ts để trang giới thiệu khoá dùng chung đúng bìa này. */
export { coverWall } from "../../../../src/lib/idiomsCover";
import { coverWall } from "../../../../src/lib/idiomsCover";
import { IDIOMS_AUTHORS, IDIOMS_TEAM, authorInitials, type IdiomsAuthor } from "../../../../src/lib/idiomsAuthors";

/** Bìa: vải màu theo Book, nền icon mờ, nhãn giấy kem có tranh và tên, khung mã QR có nền ở chân bìa. */
/**
 * Tác giả của bộ sách, ghi ở bìa, trang tên sách và trang bản quyền. Thầy dặn 07/12/2026, bổ sung đủ bốn người 08/12/2026:
 * sách tiếng Anh viết không dấu (ở đây), sách tiếng Việt viết có dấu (vietnamese-idioms/book/vi-book.ts).
 */
export const AUTHORS = IDIOMS_AUTHORS.map((a) => a.en.name);
export const AUTHOR = `${AUTHORS.slice(0, -1).join(", ")} and ${AUTHORS.at(-1)}`;
/** Những người góp sức cho cuốn sách, ghi ở trang bản quyền (thầy dặn 07/12/2026; sau này thêm 3–4 người nữa thì thêm vào đây). */
// Thầy Lâm 12/12/2026: lời cảm ơn ở trang bản quyền đổi từ Nguyen Thi Huyen sang «Tin & Zin» (đã mã hoá & vì chèn thẳng vào HTML)
export const THANKS = ["Tin &amp; Zin"];
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

function cover(volume: Volume, has: Has): Page {
  // Book 1 có tranh vẽ riêng; Book khác dùng tranh bìa trên kệ web (art-cover.webp, lam_bia_web.py, đã mờ dần đúng hình bìa Book 1:
  // thầy 16/12/2026 «cần có sự đồng nhất»); chưa có thì tạm lấy tranh thành ngữ đầu của bài giữa
  const own = volume.number === 1;
  const drawn = !own && has("cover");
  // Bìa chỉ còn tranh, tên bộ và tên Book: tên tác giả và mã QR bỏ khỏi bìa, mã QR sang trang 2 (thầy 08/12/2026)
  const hero = own ? "assets/art-frontis.webp" : drawn ? "assets/art-cover.webp" : pictureOf(volume.lessons[Math.min(2, volume.lessons.length - 1)]!, 1);
  return {
    cls: `cloth cloth${((volume.number - 1) % COVER_CLOTHS) + 1}`,
    folio: false,
    frame: false,
    art: `${coverWall(volume)}
      <div class="cover-label"><img class="plate${own ? "" : drawn ? " whole" : " wide"}" src="${hero}" alt="">
        <div class="cover-ttl"><h1>English Idioms</h1><i class="cover-rule"></i><p>${bookName(volume)}: ${esc(volume.name)}</p></div></div>`,
  };
}

/**
 * Trang 2, đối diện bìa: một tranh khác tranh bìa (thầy 08/12/2026: «tranh trang 2 cần khác tranh trang bìa») và mã QR
 * dời từ bìa sang. Tranh Rosie cầm đèn lồng là tranh đã duyệt sẵn; chưa có tệp thì về trang tranh cũ.
 */
function frontisQrPage(qr: Qr, has: Has): Page {
  if (!has("lantern")) return frontisPage(has);
  return {
    folio: false,
    frame: false,
    art: `<div class="frontis-qr-page"><img class="pic" src="assets/art-lantern.webp" alt="">
      <p class="cap">Rosie lights the way into a library full of idioms.</p>${fleuron("sprig")}
      ${qrBlock(qr, "ei", "Watch, listen, practice", "Films, audio and quizzes for every lesson, online.", "", "frontis-qr")}</div>`,
  };
}

function titlePage(volume: Volume): Page {
  return {
    cls: "title-page",
    folio: false,
    body: `<h1>English Idioms</h1><p class="sub">Learn them with Rosie’s family</p>${fleuron("sprig")}
      ${headpiece("art-openbook.webp", "grand")}
      <p class="what">${bookName(volume)}: ${esc(volume.name)}</p><p class="who">${AUTHORS.map((a) => `<span>${a}</span>`).join("")}</p><p class="house">Limio</p>`,
  };
}

function imprintPage(volume: Volume): Page {
  return {
    cls: "imprint",
    folio: false,
    body: `<div class="ex-libris"><p>This book belongs to</p><i></i></div>${fleuron("sprig")}
      <div class="notes"><p><em>English Idioms. ${bookName(volume)}: ${esc(volume.name)}.</em><br>Written by <span class="authors">${AUTHOR}.</span><br>January 2027.<br>Published by Limio, limio.vn.</p>
      ${THANKS.length ? `<p class="thanks"><em>With thanks</em> to ${listed(THANKS)}, who helped make this book.</p>` : ""}
      <p class="made-with">Made with the help of AI tools. Pictures, films, voices and songs: vidgen.vn, running Qwen-Image-2512 and Qwen-Image-Edit-2511 (pictures), LTX-2.5 (films and voices), Kokoro (read-aloud voice), ACE-Step 1.5 (songs) and Whisper large-v3 (captions and lyrics timing). Drafting the text: Qwen 3.5 and Claude.</p>
      <p>Set in Libre Caslon and Source Sans.</p></div>`,
  };
}

/**
 * Trang đôi ngay sau mục lục (thầy 08/12/2026: đưa nhóm tác giả vào sách; chiều cùng ngày: «4 tác giả cho vào 1 trang, trang còn lại
 * nói về edtech đc áp dụng vào sách»). Hai trang để mọi trang sau giữ nguyên bên trái, bên phải. Mỗi tác giả: tên, học vị, đơn vị;
 * chưa xác minh thì không ghi (src/lib/idiomsAuthors.ts). Trang công nghệ chỉ kể thứ sách THẬT SỰ có, và không nhắc tới AI
 * (chỉ dòng «Made with the help of AI tools» ở trang bản quyền được nhắc).
 */
function authorsPages(volume: Volume): Page[] {
  // thầy 09/12/2026: «bỏ cái trình độ đi … ko ghi phd msc hay học ở đâu, tạm bỏ đi» — không in học vị (Dr.) và nơi học (degree);
  // dữ liệu vẫn giữ ở idiomsAuthors.ts để bật lại khi cần.
  const card = ({ en: a, photo }: IdiomsAuthor) => `<article class="author">
      ${photo ? `<div class="monogram portrait" aria-hidden="true"><img src="assets/author-${photo}.jpg" alt=""></div>` : `<div class="monogram" aria-hidden="true">${authorInitials(a.name)}</div>`}
      <div><h3>${esc(a.name)}</h3>${a.role ? `<p class="role">${esc(a.role)}</p>` : ""}
        <p class="unit">${esc(a.unit).replace("Educational Technology program", "Educational\u00a0Technology\u00a0program")}</p></div>
    </article>`;
  const en = IDIOMS_AUTHORS;
  return [
    {
      cls: "authors-page",
      head: "English Idioms",
      title: "About the authors",
      body: `<h2>About the authors</h2>${fleuron("sprig")}<p class="team">${esc(IDIOMS_TEAM)}</p>
        <p class="team-lead">${bookName(volume)} was written by four university lecturers in Hanoi who teach, build learning tools, and study how people learn.</p>
        <div class="authors">${en.map(card).join("")}</div>`,
    },
    edtechPage(volume),
  ];
}

/** Hình nét nhỏ cho trang công nghệ (thầy 09/12/2026: «nên có vài hình nhỏ minh hoạ công nghệ đó, hình đơn giản thôi»): vẽ tay bằng SVG
 *  cùng nét mực với khung trang, không qua máy tạo ảnh; viewBox 48×48, nét = currentColor, chấm vàng = class "f". */
const TECH_ICONS = {
  qr: `<rect x="14" y="5" width="20" height="38" rx="3.5"/><path d="M21 9h6"/><rect x="17.5" y="14" width="13" height="13" rx="0.6"/>
    <rect class="f" x="19.3" y="15.8" width="3.4" height="3.4"/><rect class="f" x="25.3" y="15.8" width="3.4" height="3.4"/><rect class="f" x="19.3" y="21.8" width="3.4" height="3.4"/>
    <path d="M25.5 22.3h1.6v1.6M28.6 24.8v.1M25.5 25.4h.1"/><path d="M20 33.5h8M20 37h5"/>`,
  ar: `<rect x="5" y="23" width="26" height="19" rx="0.8"/><path d="M7.5 39l7-8 5 5 3.5-3.5 5.5 6.5"/><circle class="f" cx="25" cy="28.4" r="1.8"/>
    <rect x="21" y="5" width="15" height="25" rx="2.8" transform="rotate(14 28.5 17.5)"/><path class="f" d="M26.4 13.6l5.6 3.3-5.6 3.3z" transform="rotate(14 28.5 17.5)"/>
    <path d="M40 10c2 1.6 3 3.6 3 6M38.6 13.4c1 .8 1.5 1.8 1.5 3" />`,
  write: `<path d="M8 9h21l6 6v24H8z"/><path d="M29 9v6h6"/><path d="M13 20h15M13 25h15M13 30h9"/>
    <path d="M27 36l3.6 3.6L42 26"/><path d="M38.5 5.5l4 4-12 12-5.2 1.2 1.2-5.2z"/><path class="f" d="M25.3 22.7l1.2-5.2 4 4z"/>`,
  speak: `<rect x="18" y="5" width="12" height="22" rx="6"/><path d="M11 21a13 13 0 0 0 26 0M24 34v8M18 42h12"/><circle class="f" cx="24" cy="12" r="1.6"/><circle class="f" cx="24" cy="18" r="1.6"/>`,
  review: `<rect x="5" y="9" width="38" height="33" rx="2.5"/><path d="M5 17h38M14 5v8M34 5v8"/>
    <circle class="f" cx="12" cy="24" r="2"/><circle class="f" cx="24" cy="24" r="2"/><circle cx="36" cy="24" r="2"/>
    <circle class="f" cx="18" cy="33" r="2"/><circle cx="30" cy="33" r="2"/><path d="M14 24h8M26 24h8M20 33h8" stroke-dasharray="1.2 2"/>`,
  song: `<path d="M17 36V11l22-5v25"/><path d="M17 17l22-5"/><ellipse class="f" cx="12.5" cy="36.5" rx="5" ry="3.8" transform="rotate(-18 12.5 36.5)"/>
    <ellipse class="f" cx="34.5" cy="31.5" rx="5" ry="3.8" transform="rotate(-18 34.5 31.5)"/><path d="M6 13c2-2 4-2 6 0M3 19c3-3.4 7-3.4 10 0"/>`,
} as const;
const techIcon = (k: keyof typeof TECH_ICONS) => `<svg class="tech-icon" viewBox="0 0 48 48" aria-hidden="true">${TECH_ICONS[k]}</svg>`;

/** «Learning technology in this book»: những công nghệ sách đang dùng, mỗi thứ một ô có hình nét nhỏ; người học dùng cái nào giúp được mình. */
function edtechPage(volume: Volume): Page {
  type Tool = [keyof typeof TECH_ICONS, string, string];
  const tools: Tool[] = [
    ["qr", "Square codes", "Scan a code on any page and the matching film, audio or exercise opens on limio.vn."],
    ...(volume.lessons.some((l) => l.ar) ? ([["ar", "Pictures that come alive", "Hold your phone over a picture with the AR seal and it plays its film."]] as Tool[]) : []),
    ["write", "Rosie reads your sentence", "In the online book, write your own sentence with an idiom. Rosie fixes only what needs fixing and adds one tip."],
    ["speak", "Say it with Rosie", "In the online book, tap the microphone under an idiom and say your sentence out loud. Rosie listens, scores how clear you sounded and lets you hear yourself."],
    ["review", "Review at the right time", `Come back to each lesson 1, 3, 7, 14 and 30 days later. The plan on page ${pageOf("Your review plan")} keeps track.`],
    ...(songOf(volume) ? ([["song", "Sing along", "A song puts the idioms to music. Online, fill in the missing words with the subtitles off, then sing karaoke."]] as Tool[]) : []),
  ];
  return {
    cls: "edtech-page",
    head: "English Idioms",
    title: "Learning technology in this book",
    body: `<h2>Learning technology in this book</h2>${fleuron("sprig")}
      <p class="lede">Paper and screen work together. Use what helps you; nothing here is required.</p>
      <dl class="edtech${tools.length % 2 ? " odd" : ""}">${tools.map(([k, t, d]) => `<div>${techIcon(k)}<dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl>`,
  };
}

function contentsPage(volume: Volume): Page {
  const entry = (label: string, mark = label, cls = "", tone = "") => `<li class="${cls}"${tone ? ` style="--teal:${tone}"` : ""}><span>${esc(label)}</span><i></i><b>${pageOf(mark)}</b></li>`;
  const entries = [
    ...["About the authors", "Learning technology in this book", "Who this course is for", "Meet Rosie’s family", "How to study a lesson", "Using idioms well", "Your review plan"].map((t) => entry(t)),
    ...volume.lessons.map((l) => entry(`Lesson ${l.number}: ${l.topic}`, `lesson-${l.number}`, "lesson", toneOf(l.number))),
    ...["Thirty pictures", ...(songOf(volume) ? ["Sing along"] : []), "Where to read more"].map((t, i) => entry(t, t, i === 0 ? "lesson" : "")),
  ];
  return {
    cls: "contents-page",
    body: `<h2>Contents</h2>${fleuron("sprig")}
      <ol class="contents">${entries.join("")}</ol>
      <div class="medallions">${volume.lessons.map((l) => `<img src="${pictureOf(l, 1)}" alt="">`).join("")}</div>`,
  };
}

/** Ba mươi thành ngữ bằng tranh, mỗi tranh ghi số trang. */
function indexPage(volume: Volume): Page {
  // Mỗi bài một cột, sáu tranh xếp dọc: cột rộng hơn nên tranh to hơn hàng sáu tranh ngang trước đây.
  // Tên thành ngữ luôn chiếm hai dòng (book.css .pick figcaption span) để tranh các cột thẳng hàng ngang (thầy dặn 07/12).
  const column = (l: Book) =>
    `<section class="pick-col" style="--teal:${toneOf(l.number)}"><h3>Lesson ${l.number}</h3>${l.lesson.idioms
      .map((idiom, k) => `<figure class="pick"><img src="${pictureOf(l, k + 1)}" alt=""><figcaption><span${idiom.name.length > 32 ? ' class="long"' : ""}>${idiom.name}</span><b>${pageOf(idiomMark(l, k))}</b></figcaption></figure>`)
      .join("")}</section>`;
  return { cls: "dense book-index", head: "English Idioms", body: `<h2>Thirty idioms</h2><div class="gallery">${volume.lessons.map(column).join("")}</div>` };
}

function guidePage(qr: Qr): Page {
  return {
    cls: "guide",
    head: "English Idioms",
    body: `<h2>This book talks to your phone</h2>${fleuron("sprig")}
      <p class="centred"><span class="for-print">Point your phone camera at a square code. It opens the matching idiom or exercise on limio.vn. The first time, you will be asked to sign in.</span><span class="for-screen">Tap an Open, Play or Quiz button and the matching idiom or exercise opens. Lessons on limio.vn ask you to sign in the first time.</span></p>
      <div class="seal">${qrBlock(qr, "ei", "The whole course", "Every lesson and quiz online.", "", "tall")}</div>
      <ol class="steps"><li><strong>Look at the picture</strong> and guess what it is saying.</li><li><strong><span class="for-print">Scan the code</span><span class="for-screen">Tap the button</span></strong> to hear the idiom and practice it.</li><li><strong>Say it yourself,</strong> then <span class="for-print">write your own sentence on the ruled lines</span><span class="for-screen">type your own sentence on the lines</span>.</li></ol>
      ${arIntro(qr, "Pictures that come alive")}`,
  };
}

/** Giới thiệu AR (đầu sách và trang kết): tranh nào có dấu AR thì giơ ống kính AR của limio.vn lên là tranh chạy phim. */
function arIntro(qr: Qr, title: string): string {
  return `<aside class="ar-intro"><span class="ar-seal ar-seal-inline" aria-hidden="true">${AR_MARK}</span><div><h4>${title}</h4>
    <p><span class="for-print">Pictures with this seal come alive. Scan the code (or open limio.vn/q/eiar), allow the camera and hold your phone over the picture: it plays its film.</span><span class="for-screen">In the printed book, pictures with this seal come alive. Open the AR lens on your phone, allow the camera and hold it over the picture: it plays its film.</span></p></div>
    ${qrBlock(qr, "eiar", "The AR lens", "Point it at a picture with the seal.", "", "ar-qr")}</aside>`;
}

/** Lịch ôn in sẵn: người học ghi ngày học, rồi đánh dấu từng lần quay lại. */
function planPage(volume: Volume, qr: Qr): Page {
  const cell = (key: string) => `<td><u data-write="${own(volume, key)}"></u></td>`;
  const rows = volume.lessons.map((l) => `<tr><td>Lesson ${l.number}</td>${cell(`p${l.number}-0`)}${DAYS.map((d) => cell(`p${l.number}-${d}`)).join("")}</tr>`);
  return {
    cls: "dense own-page plan-page",
    head: "Before you begin",
    title: "Your review plan",
    body: `${headpiece("art-inkwell.webp", "low")}<h2>Your review plan</h2>
      <p class="lede">Come back to each lesson 1, 3, 7, 14 and 30 days after you study it. Cover the meanings, say each idiom aloud, check, then tick the box.</p>
      <table class="plan"><thead><tr><th>Lesson</th><th>Studied on</th>${DAYS.map((d) => `<th>Day ${d}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>
      ${box("When a phrase will not come back", "<p>Look at its picture again, make a new sentence about your own day, and try once more tomorrow.</p>")}
      ${qrBlock(qr, "eir", "Review cards online", "A few minutes of cards on limio.vn.", "", "foot")}`,
  };
}

function lessonPages(book: Book, qr: Qr, has: Has): Page[] {
  const pages = [
    openerPage(book),
    guessPage(book, qr),
    ...book.lesson.idioms.flatMap((idiom, n) => idiomPages(book, idiom, n, qr, has)),
    reviewPage(book),
    ...talkPages(book, qr),
    situationsPage(book),
    judgementsPage(book),
    fillsPage(book, qr),
    ...sentencePages(book),
    summaryPage(book),
  ];
  // tên mục («Practice», trang đoán trước…) lặp lại giữa các bài nên chỗ trỏ số trang phải kèm số bài
  const local = (s?: string) => s?.replace(/⟨p:([^⟩]+)⟩/g, `⟨p:L${book.number}/$1⟩`);
  let idiom = 0;
  const tone = toneOf(book.number);
  return pages.map((page, i) => {
    const art = page.cls === "spread-art";
    const extra = i === 0 ? [`lesson-${book.number}`] : art ? [idiomMark(book, idiom++)] : [];
    return {
      ...page,
      title: i === 0 || art ? page.title : undefined,
      marks: [...(art ? [] : (page.marks ?? []).map((m) => `L${book.number}/${m}`)), ...extra],
      art: local(page.art),
      body: local(page.body),
      tone,
    };
  });
}

/** Ba mươi tranh xáo thứ tự: nhìn tranh, nhớ lại thành ngữ. Đáp án ở chân trang thứ hai. */
function wallPages(volume: Volume): Page[] {
  const items = volume.lessons.flatMap((l) => l.lesson.idioms.map((idiom, k) => ({ name: idiom.name, src: pictureOf(l, k + 1) })));
  const shuffled = items.map((_, i) => items[(i * 7 + 3) % items.length]!);
  const figure = (x: (typeof items)[number], i: number) => `<figure class="wall"><img src="${x.src}" alt=""><figcaption><b>${i + 1}</b><u data-write="${own(volume, `w${i + 1}`)}"></u></figcaption></figure>`;
  const half = Math.ceil(shuffled.length / 2);
  const grid = (from: number, to: number) => `<div class="walls">${shuffled.slice(from, to).map((x, i) => figure(x, from + i)).join("")}</div>`;
  return [
    {
      cls: "dense own-page wall-page",
      head: bookName(volume),
      title: "Thirty pictures",
      body: `<h2>Thirty pictures</h2><p class="lede">Which idiom is behind each picture? Write it before you look anything up.</p>${grid(0, half)}`,
    },
    {
      cls: "dense own-page wall-page",
      head: bookName(volume),
      body: `<h2>Thirty pictures, continued</h2>${grid(half, shuffled.length)}<div class="answers"><p><b>Answers.</b> ${shuffled.map((x, i) => `${i + 1} ${x.name}`).join("; ")}.</p></div>`,
    },
  ];
}

/** Bài hát ôn cả Book, cuối sách (đã có video và lời). Thầy 08/12/2026: mỗi Lesson một bài ở cuối Lesson, cuối sách thêm một bài ôn
 * cũng được nhưng phong cách khác năm bài của Lesson. */
const songOf = (volume: Volume): Song | undefined => (volume.song ? SONGS[volume.number] : undefined);
/** Bài hát của một Lesson nếu đã có video (book.song) và lời (LESSON_SONGS). */
const lessonSongOf = (book: Book): Song | undefined => (book.song ? LESSON_SONGS[book.volume]?.[book.number] : undefined);
/** Thầy 08/12/2026: bài hát của Lesson nằm cuối Lesson (sau trang cuối của Lesson; số trang thành ngữ là số chung của sách). */
const lessonSongPages = (book: Book, qr: Qr): Page[] => {
  const song = lessonSongOf(book);
  return song ? [songPage(`Lesson ${book.number}`, song, qr, lessonSongId(book.volume, book.number), lessonSongCode(book.volume, book.number), "this lesson")] : [];
};

/**
 * Trang bài hát (thầy 08/12/2026: «Đưa vào sách»): bấm ảnh là bài hát chạy ngay trên trang như phim của thành ngữ,
 * bản in có mã QR; lời in hai cột, thành ngữ của Book in đậm kèm số trang để lật về.
 */
function songPage(head: string, song: Song, qr: Qr, id: string, code: string, scope: string): Page {
  const line = (l: string) => l.replace(/\{([^|}]+)\|(\d+)\.(\d+)\}/g, (_, words: string, lesson: string, k: string) => `<b>${words}</b><sup>${pageOf(`idiom-${lesson}-${k}`)}</sup>`);
  const verse = (v: Song["verses"][number]) =>
    v.lines.length ? `<section><h4>${v.label}</h4><p>${v.lines.map(line).join("<br>")}</p></section>` : `<section class="again"><h4>${v.label}</h4></section>`;
  return {
    cls: "dense song-page",
    head,
    title: "Sing along",
    body: `<h2>Sing along</h2><p class="lede">${song.about} ${songIdioms(song).length} idioms from ${scope} are in it: listen to them, then sing with Rosie.</p>
      <figure class="still song-still" data-video="${id}" data-onpage><img src="assets/phim-${id}.jpg" alt="">${CORNERS}<figcaption>${song.title}</figcaption></figure>
      <!--print--><div class="film-qr song-qr">${qrBlock(qr, code, "Play the song", "Scan, then sing along.", `data-video="${id}"`)}</div><!--/print-->
      <div class="lyrics">${song.verses.map(verse).join("")}</div>`,
  };
}

const notesPage = (volume: Volume, n: number): Page => ({
  cls: "dense own-page notes-page",
  head: bookName(volume),
  body: `${headpiece(n % 2 ? "art-basket.webp" : "art-magnifier.webp", "low")}<h2>${n % 2 ? "Words I keep" : "Idioms I want to use this week"}</h2>${ruled(12, own(volume, `n${n}`))}`,
});

function sourcePages(volume: Volume, qr: Qr): Page[] {
  return volume.lessons.map((l, i) => ({
    cls: "dense sources-page",
    head: bookName(volume),
    title: i === 0 ? "Where to read more" : undefined,
    marks: [`L${l.number}/sources`, ...(i === 0 ? ["sources"] : [])],
    body: `<h2>${i === 0 ? "Where to read more" : `Read more: Lesson ${l.number}`}</h2>${fleuron("sprig")}<div class="sources">${l.lesson.idioms.map((x) => sourceCell(x, qr)).join("")}</div>`,
  }));
}

const closingPage = (volume: Volume, qr: Qr): Page => ({
  cls: "dense sources-page sources-end",
  head: bookName(volume),
  body: `<div class="the-end">${headpiece("art-slumber.webp")}<p class="end">The end of ${bookName(volume)}</p>
    <p>The whole course continues online at limio.vn.</p></div>
    ${arIntro(qr, "Watch the pictures again")}`,
});

function backCover(qr: Qr): Page {
  return {
    cls: "teal back",
    folio: false,
    art: `<div class="back-text"><h2>Some phrases mean more than their words.</h2>${fleuron("sprig")}
      <p>Thirty everyday idioms in five lessons. Guess what each one means, picture it, hear it, use it, and come back to it before you forget.</p></div>
      <div class="back-faces">${["rosie", "arthur", "biscuit"].map((f) => `<div class="arch"><img src="assets/${f}.jpg" alt=""></div>`).join("")}</div>
      ${qrBlock(qr, "ei", "Learn with us on Limio", "limio.vn", "", "back-qr")}`,
  };
}

/** Trang chữ nhiều thì lót hoạ tiết mờ; trang nào chưa có hình thì thêm một tranh nhỏ co theo chỗ còn trống. */
function illustrate(pages: Page[]): Page[] {
  return pages.map((page, i) => {
    // mọi trang chữ đều có nền hoa văn mờ như trang tranh đối diện (thầy 09/12/2026: «page bên trái có background line pattern
    // nhưng bên phải lại không có à, đều cần có»); trang không khung (bìa, tranh tràn trang) thì không
    const wash = !page.art && page.frame !== false;
    const pictured = /<img /.test(`${page.art ?? ""}${page.body ?? ""}`);
    // trang đoán trước và trang chọn thành ngữ kín tới đáy: tranh nhỏ nằm ở góc cạnh đầu đề, không chiếm dòng nào
    const tight = /<h2>Guess first<\/h2>|<h3>Which idiom fits best\?<\/h3>/.test(page.body ?? "");
    // tranh đèn lồng nền tối, thu nhỏ ở góc thì thành vệt đen
    const drawn = tight && spot(i) === "art-lantern.webp" ? spot(i + 1) : spot(i);
    const art = `<img class="${tight ? "corner" : "filler"}" src="assets/${drawn}" alt="">`;
    return {
      ...page,
      cls: wash ? `${page.cls} washed` : page.cls,
      art: wash ? wallpaper(`wash${i}`, 1.2) : page.art,
      body: pictured ? page.body : `${page.body ?? ""}${art}`,
    };
  });
}

/** Bảng lộ trình lấy từ bài mở đầu trên web: trong sách, phần mở đầu không phải một «lesson». */
const inBook = (page: Page): Page => ({ ...page, body: page.body?.replace(">This lesson<", ">These opening pages<") });

function pagesOf(volume: Volume, qr: Qr, has: Has): Page[] {
  const first = volume.lessons[0]!;
  // phần đầu sách có số trang lẻ để trang mở bài nằm bên trái và mỗi cụm trải trên hai trang đối nhau
  const front = [
    cover(volume, has),
    frontisQrPage(qr, has),
    titlePage(volume),
    imprintPage(volume),
    contentsPage(volume),
    ...authorsPages(volume),
    indexPage(volume),
    guidePage(qr),
    whoPage(first),
    ...familyPages(first),
    studyPage(first, qr),
    inBook(usingPage(first)),
    planPage(volume, qr),
  ];
  const song = songOf(volume);
  const body = [...front, ...volume.lessons.flatMap((l) => [...lessonPages(l, qr, has), ...lessonSongPages(l, qr)]), ...wallPages(volume), ...(song ? [songPage(bookName(volume), song, qr, songId(volume.number), songCode(volume.number), "this book")] : [])];
  const end = [...sourcePages(volume, qr), closingPage(volume, qr), backCover(qr)];
  const spare = (4 - ((body.length + end.length) % 4)) % 4;
  const notes = Array.from({ length: spare }, (_, i) => notesPage(volume, i + 1));
  return numbered(varyArt(illustrate([...body, ...notes, ...end]), has));
}

export function renderVolume(volume: Volume, qr: Qr, has: Has = () => false): string {
  return renderPages(pagesOf(volume, qr, has), `English Idioms, ${bookName(volume)}`);
}

export function volumeReadingPages(volume: Volume, qr: Qr, has: Has = () => false): string[] {
  return readingOf(pagesOf(volume, qr, has));
}

/** Dữ liệu cho sách lật: phim của bài nào đủ phim; mỗi bài một bộ câu hỏi riêng. */
export function volumeData(volume: Volume) {
  const pages = pagesOf(volume, () => "", () => false);
  const sets = volume.lessons.map((l) => {
    const { quizLink, lessonLink, idioms, guess, quiz } = readerData(l);
    const from = pages.findIndex((page) => page.marks?.includes(`lesson-${l.number}`)) + 1;
    return [String(l.code), { title: `Lesson ${l.number} practice`, from, quizLink, lessonLink, idioms, guess, quiz }] as const;
  });
  // trang kết của sách: sách lật đặt ở đó nút luyện lại những câu đã làm sai
  const review = pages.findIndex((page) => page.cls?.includes("sources-end")) + 1;
  // phim của những bài đã đủ phim (khoá giống sách một bài: intro<mã> và bai<mã><a–f>)
  const films: Record<string, string> = Object.fromEntries(volume.lessons.filter((l) => l.films).flatMap((l) => Object.entries(readerData(l).films)));
  const song = songOf(volume);
  if (song) films[songId(volume.number)] = `Song: ${song.title}`;
  for (const l of volume.lessons) { const ls = lessonSongOf(l); if (ls) films[lessonSongId(l.volume, l.number)] = `Song: ${ls.title}`; }
  return { films: films as Record<string, string>, review, sets: Object.fromEntries(sets) };
}
