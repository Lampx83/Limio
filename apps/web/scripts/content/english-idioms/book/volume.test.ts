// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bookLinkTarget } from "../../../../src/lib/bookLinks";
import { readVolume } from "./content";
import { sourceCell } from "./layout";
import { renderVolume, volumeData, volumeReadingPages } from "./volume";

const source = JSON.parse(readFileSync(join(__dirname, "source/book1.json"), "utf8"));
const volume = readVolume(source);
const qr = (code: string) => `<svg data-code="${code}"></svg>`;
const html = renderVolume(volume, qr, () => true);
const sections = html.split('<section class="page ').slice(1);
const pageWith = (needle: string) => sections.findIndex((s) => s.includes(needle)) + 1;
const reading = volumeReadingPages(volume, qr, () => true);
const IDIOMS = volume.lessons.flatMap((l) => l.lesson.idioms.map((idiom, k) => ({ idiom, l, k, code: `ei${l.code}${"abcdef"[k]}`, picture: `assets/${l.number}-${k + 1}.webp` })));
const codes = (s: string) => [...s.matchAll(/<svg data-code="([^"]+)"/g)].map((m) => m[1]!);

describe("đọc một Book (năm bài) từ khoá", () => {
  it("Book 1: bài mở đầu, năm bài đúng thứ tự, ba mươi thành ngữ, mỗi cụm ba ví dụ", () => {
    expect([volume.number, volume.name]).toEqual([1, "Everyday Favorites"]);
    expect(volume.lessons.map((l) => [l.number, l.code])).toEqual([[1, 601], [2, 602], [3, 603], [4, 604], [5, 605]]);
    expect(volume.lessons[0]!.topic).toBe("Working Hard and Taking It Easy");
    expect(IDIOMS).toHaveLength(30);
    for (const { idiom } of IDIOMS) expect(idiom.examples, idiom.name).toHaveLength(3);
    for (const l of volume.lessons) {
      expect(l.quiz.title).toContain(`Lesson ${l.number}`);
      expect(l.quiz.situations).toHaveLength(6);
      expect(l.quiz.fills).toHaveLength(6);
    }
  });

  it("câu đúng sai viết kiểu nào cũng ra đúng câu cần xét, không dính lời hỏi hay dấu nháy bọc", () => {
    for (const l of volume.lessons) {
      expect(l.quiz.judgements.length).toBeGreaterThanOrEqual(5);
      for (const j of l.quiz.judgements) {
        expect(j.text).not.toMatch(/use the idiom|Is the following|Does the sentence|^["'“‘]/);
        expect((j.text.match(/"/g)?.length ?? 0) % 2, j.text).toBe(0);
      }
    }
    expect(volume.lessons[0]!.quiz.judgements[0]!.text).toBe("Practice makes perfect, so there is no point in rehearsing your speech even once.");
  });

  it("câu tình huống không dính lời hỏi, dấu nháy lẻ hay mã HTML", () => {
    for (const l of volume.lessons) {
      const texts = [...l.quiz.situations, ...l.quiz.judgements].map((q) => q.text);
      for (const t of texts) {
        expect(t).not.toMatch(/which idiom|&[a-z]+;|^["'“‘]/i);
        expect(t.match(/“/g)?.length ?? 0, t).toBe(t.match(/”/g)?.length ?? 0);
        expect((t.match(/"/g)?.length ?? 0) % 2, t).toBe(0);
      }
    }
  });

  it("điền từ còn thiếu của chính thành ngữ (fall in ____ → love), không phải từ thêm vào", () => {
    const fill = volume.lessons[2]!.quiz.fills.find((f) => f.stem === "fall in ____")!;
    expect(fill.accept).toContain(fill.answer);
    expect(fill.answer).toBe("love");
  });

  it("thiếu quiz của một bài thì báo lỗi", () => {
    const broken = JSON.parse(JSON.stringify(source));
    broken.quizzes = broken.quizzes.filter((q: { lesson: number }) => q.lesson !== 3);
    expect(() => readVolume(broken)).toThrow(/quiz.*3/);
  });
});

describe("dàn trang Book 1", () => {
  it("số trang chia hết cho 4", () => {
    expect(sections.length % 4).toBe(0);
    expect(sections.length).toBeGreaterThanOrEqual(130);
  });

  it("trang nào cũng có hình (thầy 05/12)", () => {
    expect(sections.map((s, i) => (/<img /.test(s) ? 0 : i + 1)).filter(Boolean)).toEqual([]);
  });

  it("ảnh đúng thành ngữ: tranh của cụm nằm trên trang trái, trang phải là ba ví dụ", () => {
    for (const { idiom, code, picture } of IDIOMS) {
      const at = pageWith(`<svg data-code="${code}"`);
      expect(at % 2, `${idiom.name}: trang tranh nằm bên trái`).toBe(0);
      expect(sections[at - 1], idiom.name).toContain(`src="${picture}"`);
      expect(sections[at]!.match(/<li><svg class="bullet"/g), idiom.name).toHaveLength(3);
      expect(sections[at]!.match(/<mark>/g)?.length ?? 0, `${idiom.name}: ví dụ nào cũng tô được thành ngữ`).toBeGreaterThanOrEqual(3);
      expect(sections[at]).toMatch(/<img class="headpiece/);
    }
  });

  it("trang kín chữ (đoán trước, chọn thành ngữ) đặt tranh ở góc đầu trang, không chen xuống đáy", () => {
    const tight = sections.filter((s) => s.includes("<h2>Guess first</h2>") || s.includes("<h3>Which idiom fits best?</h3>"));
    expect(tight).toHaveLength(10);
    for (const s of tight) {
      expect(s).toMatch(/<img class="corner"/);
      expect(s).not.toMatch(/<img class="filler"/);
      expect(s, "tranh đèn lồng nền tối, thu nhỏ thành vệt đen").not.toMatch(/<img class="corner" src="assets\/art-lantern/);
    }
  });

  it("bảng lộ trình in trong sách không gọi mấy trang đầu là «This lesson»", () => {
    expect(html).not.toContain(">This lesson<");
    expect(html).toContain("These opening pages");
  });

  it("sách lật biết trang kết để bày nút luyện lại câu sai", () => {
    expect(sections[volumeData(volume).review - 1]).toContain("The end of Book 1");
  });

  it("chưa có phim thì không có khung hay nút phim nào", () => {
    expect(html).not.toMatch(/data-video|Watch the (story|film)|intro film/i);
    expect(Object.keys(volumeData(volume).films)).toEqual([]);
  });

  it("bài nào đủ phim thì khung phim là ảnh của phim, tranh mực có dấu AR sang trang chữ kế bên (thầy 08/12)", () => {
    const filmed = readVolume(source, (code) => code === 601);
    const page = renderVolume(filmed, qr, () => true);
    for (const x of "abcdef") expect(page).toContain(`data-video="bai601${x}"`);
    expect(page).toContain('data-video="intro601"');
    expect(page).not.toContain('data-video="bai602a"');
    expect(page.match(/class="ar-seal"/g)).toHaveLength(30);
    expect(page).toContain('src="assets/1-1.webp"');            // vẫn đúng tranh đã làm tệp nhận diện AR
    for (const x of "abcdef") expect(page).toContain(`data-video="bai601${x}" data-onpage><img src="assets/phim-bai601${x}.jpg"`);
    expect(page.match(/<figure class="ink-ar"><img class="headpiece " src="assets\/1-[1-6]\.webp" alt=""><span class="ar-seal"/g)).toHaveLength(6);
    expect(Object.keys(volumeData(filmed).films).sort()).toEqual(["bai601a", "bai601b", "bai601c", "bai601d", "bai601e", "bai601f", "intro601"]);
    expect(Object.keys(volumeData(filmed).sets)).toEqual(["601", "602", "603", "604", "605"]);
  });

  it("có video bài hát thì thêm trang «Sing along»: phát ngay trên trang, mã QR, lời in đậm thành ngữ kèm đúng số trang (thầy 08/12)", () => {
    expect(html).not.toContain("Sing along");
    const sung = readVolume(source, () => false, () => false, (n, lesson) => n === 1 && !lesson);
    const page = renderVolume(sung, qr, () => true);
    const all = page.split('<section class="page ').slice(1);
    const at = all.findIndex((x) => x.includes("<h2>Sing along</h2>"));
    const song = all[at]!;
    expect(all.length % 4).toBe(0);
    expect(song).toContain('data-video="song1" data-onpage><img src="assets/phim-song1.jpg"');
    expect(codes(song)).toEqual(["eis1"]);
    expect(bookLinkTarget("eis1")).toBe("/read/english-idioms/videos/song1.mp4");
    expect(song).toContain("9 idioms from this book");
    expect(song).toContain("listen to them, then sing with Rosie");     // người dùng 09/12/2026: «listen for them» sai giới từ
    expect(song).not.toMatch(/listen for them/i);
    // mỗi thành ngữ in đậm trỏ đúng trang tranh của nó
    const marks = [...song.matchAll(/<b>([^<]+)<\/b><sup>(\d+)<\/sup>/g)];
    expect(marks).toHaveLength(9);
    const expected = ["practice makes perfect", "a piece of cake", "easier said than done", "hit the nail on the head", "none of someone's business",
      "don't get your hopes up", "wait and see", "green with envy", "don't cry over spilled milk"];
    marks.forEach(([, words, n], i) => expect(all[+n! - 1]!.slice(0, 200), words).toMatch(new RegExp(`^(left|right) spread-art" data-page="${n}" data-title="${expected[i]!.replace(/'/g, "’")}"`)));
    // mục lục có dòng bài hát, đúng trang
    expect(page).toMatch(new RegExp(`<span>Sing along</span><i></i><b>${at + 1}</b>`));
    expect(volumeData(sung).films).toEqual({ song1: "Song: Leo’s First Week" });
    // bản đọc chữ lớn giữ khung phát nhạc, bỏ mã QR
    const read = volumeReadingPages(sung, qr, () => true)[at]!;
    expect(read).toContain('data-video="song1"');
    expect(read).not.toMatch(/<svg|eis1/);
  });

  it("bài hát từng Lesson nằm ngay cuối Lesson, đủ sáu thành ngữ của Lesson trỏ đúng trang; cuối sách vẫn giữ bài ôn cả Book (thầy 08/12)", () => {
    const sung = readVolume(source, () => false, () => false, () => true);
    const all = renderVolume(sung, qr, () => true).split('<section class="page ').slice(1);
    expect(all.length % 4).toBe(0);
    const at = all.map((x, i) => (x.includes("<h2>Sing along</h2>") ? i : -1)).filter((i) => i >= 0);
    expect(at).toHaveLength(6);                                          // 5 Lesson + bài ôn cuối sách
    for (const [k, i] of at.slice(0, 5).entries()) {
      const n = k + 1, page = all[i]!;
      expect(page).toContain(`data-video="song1-l${n}" data-onpage><img src="assets/phim-song1-l${n}.jpg"`);
      expect(codes(page)).toEqual([`eis1l${n}`]);
      expect(bookLinkTarget(`eis1l${n}`)).toBe(`/read/english-idioms/videos/song1-l${n}.mp4`);
      const marks = [...page.matchAll(/<b>([^<]+)<\/b><sup>(\d+)<\/sup>/g)];
      expect(marks).toHaveLength(6);
      marks.forEach(([, , p]) => expect(all[+p! - 1]!).toMatch(/^(left|right) spread-art"/));
      // trang bài hát đứng ngay trước trang mở đầu Lesson sau
      if (n < 5) expect(all[i + 1]!).toContain(`Lesson ${n + 1}`);
    }
    expect(volumeData(sung).films["song1-l3"]).toBe("Song: Hearts Feel New");
  });

  it("bài nào đủ tiếng đọc thì mỗi trang thành ngữ có nút nghe, và trang ôn có phần tóm tắt như bài web", () => {
    const heard = renderVolume(readVolume(source, () => false, (code) => code === 601), qr, () => true);
    expect([...heard.matchAll(/data-audio="(\d+[a-f])"/g)].map((m) => m[1])).toEqual(["601a", "601b", "601c", "601d", "601e", "601f"]);
    expect(html).not.toContain("data-audio");                          // chưa đủ tệp thì không có nút
    const letters = (s: string) => s.replace(/<[^>]+>/g, "").replace(/[^a-zA-Z]/g, "");
    for (const l of volume.lessons) for (const line of l.lesson.summary) expect(letters(html)).toContain(letters(line).slice(0, 40));
    expect(html).toContain("<h2>Summary</h2>");
  });

  it("mỗi tranh của cụm có dấu AR đặt ngoài tranh (30 tranh Book 1 có tệp nhận diện)", () => {
    expect(html.match(/class="ar-seal"/g)).toHaveLength(30);
    expect(html).toContain('aria-label="AR: point your phone camera at this picture"');
  });

  it("trong một bài, trang ví dụ không lặp tranh nhỏ", () => {
    for (const l of volume.lessons) {
      const art = IDIOMS.filter((x) => x.l === l).map((x) => sections[pageWith(`<svg data-code="${x.code}"`)]!.match(/<img class="headpiece[^"]*" src="([^"]+)"/)![1]);
      expect(new Set(art).size, `bài ${l.number}`).toBe(6);
    }
  });

  it("thành ngữ có chuyện nguồn gốc thì thêm một trang tranh lớn và một trang chuyện", () => {
    const told = IDIOMS.filter((x) => x.idiom.origin);
    expect(told.map((x) => x.idiom.name)).toContain("couch potato");
    for (const { code, idiom } of told) {
      const at = pageWith(`<svg data-code="${code}"`);
      expect(sections[at + 1]).toContain('class="plate"');
      expect(sections[at + 2]).toContain(idiom.origin!.kind === "words" ? "<h3>Behind the words</h3>" : "<h3>Did you know?</h3>");
      expect(sections[at + 2]).toContain(idiom.origin!.sources[0]!.label.replace(/'/g, "’"));
    }
    expect(sections[pageWith(`<svg data-code="ei601c"`) + 1]).toContain("art-parade.webp");
  });

  it("trang nguồn: mỗi bài một trang sáu mã, mỗi thành ngữ đúng một link; không trang nào khác quá bốn mã", () => {
    const first = pageWith('data-title="Where to read more"');
    const links = sections.slice(first - 1, first + 4).map((s) => [...s.matchAll(/<a class="source" href="([^"]+)"/g)].map((m) => m[1]!));
    expect(links.map((l) => l.length)).toEqual([6, 6, 6, 6, 6]);
    expect(new Set(links.flat()).size).toBe(30);
    for (const url of links.flat()) expect(url).toMatch(/^https:\/\//);
    const crowded = sections.map((s, i) => [i + 1, s.match(/<(?:div|span) class="qr-code">/g)?.length ?? 0]).filter(([, n]) => n! > 4);
    expect(crowded.map(([i]) => i)).toEqual([0, 1, 2, 3, 4].map((x) => first + x));
  });

  it("mọi mã QR dẫn tới một đích trong khoá; mã của từng cụm tới đúng mục của nó", () => {
    const own = sections.flatMap(codes).filter((c) => !c.startsWith("http"));
    for (const code of own) expect(bookLinkTarget(code), code).toMatch(/english-idioms/);
    for (const { idiom, code, k } of IDIOMS) {
      const slug = idiom.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      expect(bookLinkTarget(code), code).toMatch(new RegExp(`/lessons/[0-9a-f-]{36}#muc-${k + 1}-${slug}$`));
    }
    for (const l of volume.lessons) expect(bookLinkTarget(`ei${l.code}q`)).toMatch(/\?tab=tasks#bai-tap$/);
  });

  it("mục lục và danh mục thành ngữ chỉ đúng số trang", () => {
    const entries = [...html.matchAll(/<li class="[^"]*"(?: style="[^"]*")?><span>([^<]+)<\/span><i><\/i><b>(\d+)<\/b><\/li>/g)].map((m) => [m[1]!, +m[2]!] as const);
    for (const l of volume.lessons) {
      const entry = entries.find(([t]) => t.startsWith(`Lesson ${l.number}:`));
      expect(sections[entry![1] - 1]).toContain(`<h1>${l.topic}</h1>`);
    }
    const index = [...html.matchAll(/<figure class="pick"><img src="([^"]+)" alt=""><figcaption><span(?: class="long")?>[^<]+<\/span><b>(\d+)<\/b><\/figcaption><\/figure>/g)];
    expect(index).toHaveLength(30);
    for (const [, src, page] of index) expect(sections[+page! - 1]).toContain(`src="${src}"`);
  });

  it("lịch ôn in sẵn (ngày 1, 3, 7, 14, 30) cho cả năm bài, kèm mã tới thẻ ôn", () => {
    const page = sections[pageWith('data-title="Your review plan"') - 1]!;
    for (const day of [1, 3, 7, 14, 30]) expect(page).toContain(`<th>Day ${day}</th>`);
    expect(page.match(/<tr><td>Lesson \d/g)).toHaveLength(5);
    expect(codes(page)).toEqual(["eir"]);
    expect(bookLinkTarget("eir")).toBe("/learn/english-idioms/flashcards");
  });

  it("bức tường tranh cuối sách: ba mươi tranh đánh số, xáo thứ tự, có đáp án in lộn ngược", () => {
    const at = pageWith('data-title="Thirty pictures"');
    const two = sections[at - 1]! + sections[at]!;
    const pictures = [...two.matchAll(/<figure class="wall"><img src="assets\/(\d-\d)\.webp" alt=""><figcaption><b>(\d+)<\/b>/g)];
    expect(pictures.map((p) => +p[2]!)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(new Set(pictures.map((p) => p[1])).size).toBe(30);
    expect(pictures.slice(0, 6).map((p) => p[1]![0]).join("")).not.toBe("111111");
    const answers = two.match(/<div class="answers">([\s\S]*?)<\/div>/)![1]!;
    for (const [, key, n] of pictures) {
      const [l, k] = key!.split("-").map(Number);
      expect(answers.replace(/’/g, "'")).toContain(`${n} ${volume.lessons[l! - 1]!.lesson.idioms[k! - 1]!.name}`);
    }
    expect(two.match(/data-write="l600\.w\d+"/g)).toHaveLength(30);
  });

  it("chỗ viết có mã riêng, không trùng nhau giữa các bài", () => {
    const keys = [...html.matchAll(/data-write="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of volume.lessons) expect(keys.filter((k) => k.startsWith(`l${l.code}.`)).length).toBeGreaterThanOrEqual(25);
  });

  it("quiz trong sách: mỗi bài một bộ riêng, nút trên trang gọi đúng bộ", () => {
    const data = volumeData(volume);
    expect(Object.keys(data.sets!)).toEqual(["601", "602", "603", "604", "605"]);
    for (const l of volume.lessons) {
      const set = data.sets![String(l.code)]!;
      expect(set.quizLink).toBe(`https://limio.vn/q/ei${l.code}q`);
      expect(set.idioms).toHaveLength(6);
      expect(set.title).toBe(`Lesson ${l.number} practice`);
      expect(sections[set.from - 1]).toContain(`<h1>${l.topic}</h1>`);
      expect(html).toContain(`data-quiz="${l.code}"`);
    }
  });

  it("tên Book đúng chỗ, không còn gọi là một bài", () => {
    expect(sections[0]).toContain("Book 1");
    expect(sections[0]).toContain("Everyday Favorites");
    expect(html).toContain("The end of Book 1");
    expect(html).not.toMatch(/The end of Lesson|lesson edition/i);
  });

  // 05/12 thầy dặn không nói đến AI; 07/12 thầy cho đúng một dòng nhỏ ở trang bản quyền (p.made-with) nêu vidgen.vn (không chữ «Vidgen» trần, thầy 12/12) và mô hình.
  it("chỉ dòng nhỏ ở trang bản quyền nói đến AI, ngoài ra không chỗ nào (thầy 05/12, 07/12)", () => {
    expect(html.match(/<p class="made-with">[^<]*\bAI\b[^<]*vidgen\.vn[^<]*<\/p>/g)).toHaveLength(1);
    const visible = (text: string) =>
      text.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<p class="made-with">[\s\S]*?<\/p>/g, " ").replace(/<[^>]+>/g, " ");
    for (const piece of [html, reading.join(" "), JSON.stringify(volumeData(volume))]) expect(visible(piece).match(/.{0,40}\b(AI|A\.I\.|artificial intelligence|AI-generated)\b.{0,40}/g) ?? []).toEqual([]);
  });

  it("bản đọc chữ lớn: đủ số trang, bỏ đồ chỉ có trên giấy, đáp án giấu sau nút mở", () => {
    expect(reading).toHaveLength(sections.length);
    const all = reading.join("\n");
    expect(all).not.toMatch(/<svg|qr-url|class="runhead"|<div class="answers">/);
    expect(all).toContain('data-quiz="603"');
    expect(reading.filter((p) => !p.trim())).toEqual([]);
  });
});

describe("bìa các Book sau theo đúng bìa Book 1 (thầy 16/12/2026)", () => {
  const coverOf = (number: number, has: (art: string) => boolean) => renderVolume({ ...volume, number }, qr, has).split('<section class="page ')[1]!;

  it("Book có tranh bìa riêng (art-cover.webp) thì dùng tranh đó, cùng khung tranh với Book 1", () => {
    const cover = coverOf(2, () => true);
    expect(cover).toContain('class="plate whole" src="assets/art-cover.webp"');
    expect(cover).not.toContain("plate wide");
  });

  it("chưa có tranh bìa riêng thì tạm lấy tranh thành ngữ; Book 1 vẫn là tranh Grandpa Arthur", () => {
    expect(coverOf(2, () => false)).toContain("plate wide");
    expect(coverOf(1, () => true)).toContain('class="plate" src="assets/art-frontis.webp"');
  });
});

describe("câu điền từ của Book 2 trở đi là cả câu văn", () => {
  it("lấy đáp án từ lựa chọn đúng khi đề là câu, không phải thành ngữ khuyết chữ", () => {
    const changed = structuredClone(source);
    const q = changed.quizzes[0].questions.find((x: { key: string }) => x.key.endsWith("-g2"));
    q.prompt = "Fill in the missing part of the idiom (one word, no capitalization):\nHe is completely ____ shape.";
    q.options = [{ label: "out", isCorrect: true }];
    const fill = readVolume(changed).lessons[0]!.quiz.fills[1]!;
    expect([fill.stem, fill.answer]).toEqual(["He is completely ____ shape.", "out"]);
  });

  it("đề ghi thành ngữ khác với tên trong bài (the ____ is ticking) thì vẫn lấy đáp án đúng của câu", () => {
    const changed = structuredClone(source);
    const q = changed.quizzes[0].questions.find((x: { key: string }) => x.key.endsWith("-g2"));
    q.prompt = "Fill in the missing part of the idiom (one word, no capitalization):\nthe ____ is ticking";
    q.options = [{ label: "clock", isCorrect: true }];
    expect(readVolume(changed).lessons[0]!.quiz.fills[1]!.answer).toBe("clock");
  });
});

describe("thành ngữ chưa có nguồn đọc thêm", () => {
  it("trang nguồn dẫn tới trang TÌM KIẾM của Wiktionary và ghi rõ là tìm, không giả làm trang mục từ", () => {
    const cell = sourceCell({ name: "the rumor mill", origin: null } as never, qr);
    expect(cell).toContain("https://en.wiktionary.org/w/index.php?search=the%20rumor%20mill");
    expect(cell).toContain("<b>Search Wiktionary</b>"); // nhãn ngắn: tên cụm đã ở đầu ô, nhãn dài làm tràn trang (Book 8, trang 181)
  });
});

describe("Book ít bài", () => {
  it("Book chỉ có hai bài (Book 36) vẫn dựng được trang và dữ liệu", () => {
    const two = structuredClone(source);
    two.lessons = two.lessons.slice(0, 3); // «Start here» + 2 bài
    two.volume = { ...two.volume, number: 36 }; // Book 1 có tranh bìa riêng nên không lộ lỗi
    two.quizzes = two.quizzes.slice(0, 2);
    const volume = readVolume(two);
    expect(volume.lessons).toHaveLength(2);
    expect(() => volumeData(volume)).not.toThrow();
    expect(() => renderVolume(volume, () => "", () => true)).not.toThrow();
  });
});

describe("trang đoán nghĩa", () => {
  it("có từ hai nghĩa dài thì bảng nối thu gọn (Book 19 trang 49 tràn 9 px)", () => {
    const volume = readVolume(source);
    const page = () => renderVolume(volume, () => "", () => true);
    expect(page()).not.toContain('class="match long"');
    const choices = volume.lessons[0]!.lesson.guess.choices;
    for (const i of [0, 1]) choices[i]!.meaning = "to try to match the lifestyle or possessions of your neighbours or friends so as not to seem poorer";
    expect(page()).toContain('class="match long"');
  });
});

