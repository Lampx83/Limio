// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bookLinkTarget } from "../../../../src/lib/bookLinks";
import { readBook } from "./content";
import { idiomPages, markIdiom, originArt, readerData, readingPages, renderBook, varyArt, type Page } from "./layout";

const book = readBook(JSON.parse(readFileSync(join(__dirname, "source/en.json"), "utf8")));
const qr = (code: string) => `<svg data-code="${code}"></svg>`;
const html = renderBook(book, qr);
/** Bản khi đã có đủ tranh vẽ riêng (art.py) cho bìa, trang đầu và các trang chuyện. */
const drawnHtml = renderBook(book, qr, () => true);
const LETTERS = "abcdef";
const FILMS = [...LETTERS].map((x) => `bai501${x}`);
const N = book.lesson.idioms.length;
const TOLD = book.lesson.idioms.filter((i) => i.origin);
const PAGES = 44;

describe("tranh riêng cho trang chuyện nguồn gốc (hộp có tranh trên bài web)", () => {
  const told = book.lesson.idioms.find((i) => i.origin)!;
  const withImage = { ...told, origin: { ...told.origin!, image: "/api/lesson-media/images/u1-17-abc.webp" } };

  it("có tệp tranh thì trang trước chuyện dùng đúng tranh đó, đặt tên theo tệp trong kho", () => {
    expect(originArt(withImage.origin)).toBe("nguon-u1-17-abc");
    const page = idiomPages(book, withImage, 0, qr, (art) => art === "nguon-u1-17-abc")[2]!;
    expect(page.art).toContain('src="assets/art-nguon-u1-17-abc.webp"');
    expect(page.art).toContain(told.origin!.title.replace(/^./, (c) => c.toUpperCase()));
  });

  it("chưa có tệp tranh trong thư mục ảnh thì trang vẫn dựng như cũ, không trỏ vào tệp thiếu", () => {
    const page = idiomPages(book, withImage, 0, qr, () => false)[2]!;
    expect(page.art ?? "").not.toContain("art-nguon-");
    expect(originArt(told.origin!)).toBeNull();
  });
});

describe("tranh trang trí dùng chung không lặp (thầy 16/12/2026: «đừng dùng đi dùng lại vài ảnh»)", () => {
  const piece = (name: string, cls = "headpiece low") => `<img class="${cls}" src="assets/art-${name}.webp" alt="">`;
  const pages: Page[] = [1, 2, 3, 4].map((i) => ({ body: `<h2>Trang ${i}</h2>${piece("inkwell")}` }));
  const has = (art: string) => /^inkwell-v[1-3]$/.test(art);
  const srcs = (list: Page[]) => list.map((p) => p.body!.match(/art-([a-z0-9-]+)\.webp/)![1]);

  it("mỗi lần dùng một tên tranh là một tranh khác, lần lượt qua bản gốc và các biến thể có sẵn", () => {
    expect(srcs(varyArt(pages, has))).toEqual(["inkwell", "inkwell-v1", "inkwell-v2", "inkwell-v3"]);
  });

  it("hết biến thể thì quay vòng, và độ lệch đổi thứ tự bắt đầu để mỗi Book mở đầu bằng tranh khác", () => {
    expect(srcs(varyArt([...pages, ...pages].slice(0, 5), has))[4]).toBe("inkwell");
    expect(srcs(varyArt(pages, has, 2))).toEqual(["inkwell-v2", "inkwell-v3", "inkwell", "inkwell-v1"]);
  });

  it("chưa có biến thể nào thì giữ nguyên trang", () => {
    expect(varyArt(pages, () => false)).toEqual(pages);
  });

  it("chỉ đổi tranh nhỏ trên trang (headpiece, filler, corner); tranh tràn trang và ảnh khác giữ nguyên", () => {
    const mixed: Page[] = [{ body: piece("inkwell", "pic") }, { art: `<img src="assets/art-inkwell.webp">`, body: piece("inkwell", "filler") }, { body: piece("inkwell", "corner") }];
    const out = varyArt(mixed, has);
    expect(out[0]).toEqual(mixed[0]);
    expect(out[1]!.art).toBe(mixed[1]!.art);
    expect(srcs([out[1]!, out[2]!])).toEqual(["inkwell", "inkwell-v1"]);
  });
});

describe("dàn trang sách", () => {
  const sections = html.split('<section class="page ').slice(1);
  const pageWith = (needle: string) => sections.findIndex((s) => s.includes(needle)) + 1;

  it("mỗi ô mã QR có sẵn nút vuông cùng chỗ cho bản đọc online; ô chỉ có đường dẫn thì nút mở đường dẫn đó", () => {
    const blocks = [...html.matchAll(/<div class="qr [^"]*" ([^>]*)><div class="qr-code"><svg data-code="([a-z0-9]+)"><\/svg><span class="qr-play"><svg[\s\S]*?<\/svg><b>(\w+)<\/b><\/span><\/div>/g)];
    expect(blocks.length).toBe([...html.matchAll(/<div class="qr-code">/g)].length);
    for (const [, target, code, label] of blocks) {
      if (target!.startsWith("data-quiz")) expect(label).toBe("Quiz");
      else if (target!.startsWith("data-video")) expect(label).toBe("Play");
      else expect([target, label]).toEqual([`data-link="https://limio.vn/q/${code}"`, "Open"]);
    }
  });

  it("ô mở đường dẫn (thầy 05/12): bản online vẫn giữ mã QR, nút Open nằm bên dưới", () => {
    const cards = [...html.matchAll(/<div class="qr ([^"]*)" (data-[a-z]+)=/g)];
    expect(cards.some((c) => c[2] === "data-link")).toBe(true);
    for (const [, cls, kind] of cards) expect([kind, cls!.split(" ").includes("scan")]).toEqual([kind, kind === "data-link"]);
    const css = readFileSync(join(__dirname, "book.css"), "utf8");
    expect(css).toMatch(/\.online :is\(\.qr\.scan, \.source\) \.qr-code > svg \{ display: block;/);
  });

  it("nút phim chỉ ghi «Play» (thầy 05/12)", () => {
    const reader = readFileSync(join(__dirname, "reader/reader.js"), "utf8");
    expect(reader).toContain('spot.quiz ? "Start quiz" : "Play";');
    expect(reader).toContain('action(video ? "Play" : "Start quiz", PLAY)');
  });

  it("lời hướng dẫn quét mã chỉ dành cho bản in; bản online bảo bấm nút", () => {
    expect(html).toMatch(/<span class="for-print">Point your phone camera[^<]*<\/span><span class="for-screen">Tap an Open, Play or Quiz button/);
    const reading = readingPages(book, qr).join("");
    expect(reading).not.toMatch(/Point your phone camera|Scan the code|qr-play/);
    expect(reading).toContain("Tap an Open, Play or Quiz button");
  });

  const LINKS = book.lesson.idioms.map((i) => i.origin?.sources[0]!.url ?? `https://en.wiktionary.org/wiki/${i.name.replace(/ /g, "_").replace(/'/g, "%27")}`);

  it("trang nguồn (thầy 05/12 tối): mỗi thành ngữ đúng một link; bản in là mã QR, bản điện tử bấm thẳng vào link", () => {
    const links = [...html.matchAll(/<a class="source" href="([^"]+)" target="_blank" rel="noopener" data-link="([^"]+)"><span class="qr-code"><svg data-code="([^"]+)"><\/svg><span class="qr-play"><svg[\s\S]*?<\/svg><b>Open<\/b><\/span><\/span>/g)];
    expect(links.map((l) => l[1])).toEqual(LINKS);
    for (const [, href, link, code] of links) expect([link, code]).toEqual([href, href]);
    const reading = readingPages(book, qr).join("");
    for (const url of LINKS) expect(reading).toContain(`href="${url}"`);
    expect(reading).not.toContain("qr-code");
  });

  it("chỗ viết (thầy 05/12): hai trang đối nhau chia sáu ô theo sáu thành ngữ; bản in là dòng kẻ, bản điện tử gõ được vào đúng chỗ đó", () => {
    const at = pageWith('data-title="Your sentences"');
    expect(at % 2, "trang đầu nằm bên trái").toBe(0);
    const own = sections[at - 1]! + sections[at]!;
    const slots = [...own.matchAll(/<li><h3>([\s\S]*?)<\/h3><div class="ruled" data-write="(l501\.s\d)">((?:<i><\/i>){3})<\/div><\/li>/g)];
    expect(slots.map((s) => s[2])).toEqual([1, 2, 3, 4, 5, 6].map((n) => `l501.s${n}`));
    slots.forEach((s, n) => expect(s[1]).toContain(book.lesson.idioms[n]!.name.replace(/'/g, "’")));

    // mọi chỗ để viết đều gõ được: câu riêng, ôn nhanh, tình huống, đúng sai, điền từ, sáu câu, ghi chú
    const keys = [...html.matchAll(/data-write="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => k.startsWith("l501."))).toBe(true);
    expect(keys.length).toBe(N + 1 + book.quiz.situations.length + book.quiz.judgements.length + book.quiz.fills.length + N + 1);   // sáu câu riêng + ô ghi chú (bỏ ô nhớ lại và nghe ngoài đời, 09/12)
    expect(html).not.toMatch(/<div class="ruled">|<div class="own">(?:<p>[^<]*<\/p>)?<div><\/div>/);

    const reading = readingPages(book, qr).join("");
    expect([...reading.matchAll(/data-write="/g)].length).toBe(keys.length);
    expect(reading).not.toMatch(/data-write="[^"]+"><i>/);
    expect(html).toMatch(/<span class="for-print">write your own sentence[^<]*<\/span><span class="for-screen">type your own sentence/);
  });

  it("các trang của một thành ngữ không trang nào dùng lại tranh của trang khác, kể cả khi chưa có tranh riêng (thầy 05/12)", () => {
    for (const doc of [html, drawnHtml]) {
      const pages = doc.split('<section class="page ').slice(1);
      for (const [n, film] of FILMS.entries()) {
        const first = pages.findIndex((p) => p.includes(`data-video="${film}"`));
        // ink-N.webp là chính bức N.webp đã làm trắng nền, nên tính là một
        const art = pages.slice(first, first + (book.lesson.idioms[n]!.origin ? 4 : 2)).flatMap((p) => [...p.matchAll(/src="assets\/(?:ink-)?([^"]+)\.(?:webp|jpg)"/g)].map((m) => m[1]!));
        expect(art, film).toEqual([...new Set(art)]);
      }
    }
  });

  it("số trang chia hết cho 4 để đóng sách được", () => {
    expect(sections.length).toBe(PAGES);
    expect(PAGES % 4).toBe(0);
  });

  it("mục lục chỉ đúng số trang", () => {
    const contents = [...html.matchAll(/<li class="[^"]*"><span>([^<]+)<\/span><i><\/i><b>(\d+)<\/b><\/li>/g)].map((m) => [m[1]!, +m[2]!] as const);
    expect(contents.length).toBeGreaterThanOrEqual(11);
    for (const [title, page] of contents) {
      const heading = title.replace(/^Lesson 1: /, "").replace(/'/g, "’");
      expect(sections[page - 1]!.replace(/'/g, "’"), `${title} → trang ${page}`).toContain(`data-title="${heading}"`);
    }
  });

  it("thành ngữ có chuyện thì bốn trang liền nhau (phim, cách dùng, tranh chuyện, chuyện), chưa có thì hai trang", () => {
    const starts = FILMS.map((film) => pageWith(`data-video="${film}"`));
    for (const [n, idiom] of book.lesson.idioms.entries()) {
      const first = starts[n]!;
      expect(first % 2, "tranh phim nằm trang trái").toBe(0);
      expect(sections[first - 1]).toContain(`data-code="ei501${LETTERS[n]}"`);
      expect(sections[first]).toContain('class="examples"');
      const next = starts[n + 1] ?? pageWith('data-title="Quick review"');
      expect(next - first, idiom.name).toBe(idiom.origin ? 4 : 2);
      if (!idiom.origin) continue;
      expect(sections[first + 1]).toContain("story-plate");
      expect(sections[first + 2]).toContain(idiom.origin.kind === "words" ? "<h3>Behind the words</h3>" : "<h3>Did you know?</h3>");
    }
  });

  it("trang phim (thầy 05/12): phần thiết kế ở trên, ô phim ở giữa, mã QR của phim ngay dưới (chỉ bản in); trang cách dùng không còn mã", () => {
    for (const [n, film] of FILMS.entries()) {
      // ảnh chờ là khung hình đủ trên dưới của cảnh quay; bấm thì phim chạy ngay tại khung
      expect(html).toContain(`<figure class="still mid" data-video="${film}" data-onpage><img src="assets/phim-${film}.jpg" alt="">`);
      const at = pageWith(`data-video="${film}"`) - 1;
      const page = sections[at]!;
      expect(page.match(/<figure/g)).toHaveLength(1);
      const order = ['class="crest"', 'class="still mid"', 'class="motto"', `data-code="ei501${LETTERS[n]}"`, "Tap the picture"].map((mark) => page.indexOf(mark));
      expect(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1]!))).toBe(true);
      expect(page).toMatch(/<!--print--><div class="film-qr"><div class="qr [^"]*" data-video=/);
      // bản in không lặp câu ví dụ đã có ở trang đối diện, trang đó cũng không còn mã
      expect(page).not.toMatch(/<mark>|What it means/);
      expect(sections[at + 1]).not.toContain('class="qr');
      const reading = readingPages(book, qr)[at]!;
      expect(reading).not.toContain("Watch the film");
      expect(reading).toContain("Tap the picture");
    }
    expect(html).not.toMatch(/data-(from|to)=/);
  });

  it("nút Open dưới mã QR (thầy 05/12: rõ nhưng cần tinh tế hơn): viên viền vàng tách khỏi mã, chữ xanh trên nền sáng, bìa sau thì chữ kem trên nền xanh", () => {
    const css = readFileSync(join(__dirname, "book.css"), "utf8");
    const pill = css.match(/^\.online :is\(\.qr\.scan, \.source\) \.qr-code \.qr-play \{([^}]*)\}/m)?.[1] ?? "";
    expect(pill).toContain("border: 0.25mm solid var(--gold);");
    expect(pill).toContain("border-radius: 10mm;");
    expect(pill).toContain("background: #fffdf6;");
    expect(pill).toContain("color: var(--teal);");
    expect(css).toMatch(/^\.online \.teal \.qr\.scan \.qr-code \.qr-play \{[^}]*background: transparent;[^}]*color: var\(--cream\);/m);
  });

  it("khung phim đúng tỷ lệ phim 16:9, ở trang sách lẫn bản đọc chữ lớn (thầy 05/12: khung thấp, cắt mất trên dưới)", () => {
    const css = readFileSync(join(__dirname, "book.css"), "utf8");
    expect(css).toMatch(/^\.still img \{[^}]*aspect-ratio: 16 \/ 9;/m);
    expect(css).not.toMatch(/^\.still(\.mid)? \{[^}]*[ ;{]height:/m);
    expect(readFileSync(join(__dirname, "reader/reader.css"), "utf8")).toMatch(/\.reading \.still img \{[^}]*aspect-ratio: 16 \/ 9;/);
  });

  it("chế bản trang trí: trang tranh mang số chương La Mã và khung có hoa thị góc, ví dụ đầu dòng bằng hoạ tiết của thành ngữ", () => {
    for (const [n, numeral] of ["I", "II", "III", "IV", "V", "VI"].entries()) {
      const first = pageWith(`data-video="${FILMS[n]}"`);
      expect(sections[first - 1]).toContain(`<p class="numeral">${numeral}</p>`);
      expect(sections[first - 1]!.match(/<svg class="corners"/g)).toHaveLength(1);
      expect(sections[first]).toMatch(/<ul class="examples"><li><svg class="bullet"/);
    }
  });

  it("chữ «Read more on page …» và trang ghi chú xuất bản trỏ đúng trang nguồn", () => {
    const at = pageWith('data-title="Where to read more"');
    const refs = [...html.matchAll(/Read more on page (\d+)/g)].map((m) => +m[1]!);
    expect(refs).toEqual(TOLD.map(() => at));
    expect(sections[3]).toContain(`on page ${at}.`);
  });

  it("không trang nào quá 4 mã QR, riêng trang nguồn đủ 6 (thầy 05/12 tối)", () => {
    const counts = sections.map((s) => s.match(/<(?:div|span) class="qr-code">/g)?.length ?? 0);
    const at = pageWith('data-title="Where to read more"');
    expect(counts.map((n, i) => [i + 1, n]).filter(([, n]) => n! > 4)).toEqual([[at, 6]]);
  });

  it("một trang sáu mã, mỗi mã một ô có tên thành ngữ; trang sau khép sách", () => {
    const at = pageWith('data-title="Where to read more"');
    const [list, last] = [sections[at - 1]!, sections[at]!];
    expect([...list.matchAll(/<div class="source-cell"><h3>([^<]+)<\/h3><a class="source"/g)]).toHaveLength(N);
    expect(last).toContain("The end of Lesson 1");
    expect(last).toContain("art-slumber.webp");
    expect(last).not.toContain('class="source"');
    expect(at + 2, "sau đó chỉ còn bìa sau").toBe(PAGES);
    const css = readFileSync(join(__dirname, "book.css"), "utf8");
    expect(css).toMatch(/^\.sources \{[^}]*grid-template-columns: 1fr 1fr;[^}]*column-gap: 22mm;/m);
    expect(css).toMatch(/^\.source \{[^}]*flex-direction: column;/m);
  });

  it("trong sách không chỗ nào nói đến AI (thầy 05/12)", () => {
    const visible = (text: string) => text.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ");
    const pieces = [html, readingPages(book, qr).join(" "), JSON.stringify(readerData(book)), readFileSync(join(__dirname, "reader/reader.html"), "utf8"), readFileSync(join(__dirname, "reader/reader.js"), "utf8")];
    for (const piece of pieces) expect(visible(piece).match(/.{0,40}\b(AI|A\.I\.|artificial intelligence|AI-generated)\b.{0,40}/g) ?? []).toEqual([]);
  });

  const reading = readingPages(book, qr);
  const all = reading.join("\n");

  it("mỗi trang in có một bản đọc cùng số thứ tự", () => {
    expect(reading).toHaveLength(PAGES);
    expect(reading[12]).toContain("Guess first");
    expect(reading.filter((page) => !page.trim())).toEqual([]);
  });

  it("trang Guess first có đủ sáu hàng nối, mỗi hàng hai vòng tròn, để sách lật cho bấm nối dây (thầy 12/12/2026)", () => {
    const page = html.match(/<div class="match" data-match="[^"]+">[\s\S]*?<\/div>\s*<p class="small"/)?.[0] ?? "";
    expect(page).toMatch(/data-match="l\d+\.m"/);
    expect(page.match(/<div class="match-row">/g)).toHaveLength(6);
    expect(page.match(/<i><\/i>/g)).toHaveLength(12);
  });

  it("bỏ đồ trang trí chỉ có nghĩa trên giấy: hoa văn SVG, mã QR, địa chỉ để gõ tay, đầu trang, số trang", () => {
    expect(all).not.toMatch(/<svg|qr-code|qr-url|class="runhead"|class="folio"|data-write="[^"]+"><i>/);
  });

  it("giữ nội dung và chỗ bấm: phim, quiz, ảnh, dấu câu cong", () => {
    for (const film of ["intro501", ...FILMS]) expect(all).toContain(`data-video="${film}"`);
    expect(all).toContain('data-quiz="1"');
    expect(all).toContain('src="assets/ink-1.webp"');
    expect(all).toContain("Rosie’s family");
  });

  it("kiểu dáng của khung sách lật (thanh đáy, bảng nối của quiz…) không ăn lan vào chữ đọc trùng tên lớp", () => {
    const used = new Set([...all.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/)));
    const css = readFileSync(join(__dirname, "reader/reader.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const leaking = [...css.matchAll(/([^{}@]+)\{/g)]
      .flatMap((m) => m[1]!.split(/,(?![^(]*\))/))
      .map((selector) => selector.trim())
      .filter((selector) => {
        const first = /^(?:\.[\w-]+)+/.exec(selector)?.[0];
        return first !== undefined && first.slice(1).split(".").every((name) => used.has(name));
      });
    expect(leaking).toEqual([]);
  });

  it("đáp án (in lộn ngược trên giấy) thì trên điện thoại giấu sau một nút mở", () => {
    expect(reading.filter((page) => page.includes('<details class="answers"><summary>Show the answers</summary>'))).toHaveLength(1);
    expect(all).not.toContain('<div class="answers">');
  });
});

describe("vòng tròn trên đầu trang thành ngữ (thầy 11/12/2026: «vòng tròn số trên để nhân vật»)", () => {
  it("có ảnh mặt người đi cùng Rosie thì vòng trên là ảnh đó, số bài vẫn ở vòng dưới", () => {
    const faced = renderBook(book, qr, (art) => art === "mat-501a");
    expect(faced).toContain('<span class="medal face"><img src="assets/art-mat-501a.webp" alt=""></span><p class="numeral">I</p>');
    expect(faced.match(/class="medal face"/g)).toHaveLength(1);
  });

  it("chưa có ảnh thì vòng trên giữ hoạ tiết cũ", () => {
    expect(html).not.toContain("medal face");
    expect(html.match(/<span class="medal"><svg/g)).toHaveLength(N);
  });
});

describe("tô đậm thành ngữ", () => {
  it("«one comes» nhận chủ ngữ và dạng động từ trong câu thật", () => {
    const name = "cross that bridge when one comes to it";
    expect(markIdiom("We'll cross that bridge when we come to it.", name)).toBe("We'll <mark>cross that bridge when we come to it</mark>.");
    expect(markIdiom("Mia can cross that bridge when she comes to it.", name)).toBe("Mia can <mark>cross that bridge when she comes to it</mark>.");
    expect(markIdiom("He crossed that bridge when he came to it.", name)).toBe("He <mark>crossed that bridge when he came to it</mark>.");
  });
});
