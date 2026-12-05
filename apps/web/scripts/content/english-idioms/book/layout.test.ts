// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bookLinkTarget } from "../../../../src/lib/bookLinks";
import { readBook } from "./content";
import { markIdiom, readingPages, renderBook } from "./layout";

const book = readBook(JSON.parse(readFileSync(join(__dirname, "source/en.json"), "utf8")));
const qr = (code: string) => `<svg data-code="${code}"></svg>`;
const html = renderBook(book, qr);
/** Bản khi đã có đủ tranh vẽ riêng (art.py) cho bìa, trang đầu và các trang chuyện. */
const drawnHtml = renderBook(book, qr, () => true);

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
    expect(html).toMatch(/<span class="for-print">Point your phone camera[^<]*<\/span><span class="for-screen">Tap a square button/);
    const reading = readingPages(book, qr).join("");
    expect(reading).not.toMatch(/Point your phone camera|Scan the code|qr-play/);
    expect(reading).toContain("Tap a square button");
  });

  it("trang nguồn (thầy 05/12): bản in có mã QR cạnh mỗi nguồn, bản điện tử bấm thẳng vào link", () => {
    const urls = book.lesson.idioms.flatMap((i) => i.origin.sources.map((s) => s.url));
    const links = [...html.matchAll(/<a class="source" href="([^"]+)" target="_blank" rel="noopener" data-link="([^"]+)"><span class="qr-code"><svg data-code="([^"]+)"><\/svg><span class="qr-play"><svg[\s\S]*?<\/svg><b>Open<\/b><\/span><\/span>/g)];
    expect(links.map((l) => l[1])).toEqual(urls);
    for (const [, href, link, code] of links) expect([link, code]).toEqual([href, href]);
    const reading = readingPages(book, qr).join("");
    for (const url of urls) expect(reading).toContain(`href="${url}"`);
    expect(reading).not.toContain("qr-code");
  });

  it("chỗ viết (thầy 05/12): trang cuối bài chia bốn ô theo bốn thành ngữ; bản in là dòng kẻ, bản điện tử gõ được vào đúng chỗ đó", () => {
    const own = sections.find((s) => s.includes('data-title="Your sentences"'))!;
    const slots = [...own.matchAll(/<li><h3>([\s\S]*?)<\/h3><div class="ruled" data-write="(l1\.s\d)">((?:<i><\/i>){3})<\/div><\/li>/g)];
    expect(slots.map((s) => s[2])).toEqual(["l1.s1", "l1.s2", "l1.s3", "l1.s4"]);
    slots.forEach((s, n) => expect(s[1]).toContain(book.lesson.idioms[n]!.name.replace(/'/g, "’")));

    // mọi chỗ để viết trong sách đều gõ được: câu riêng (4), ôn nhanh (1), tình huống, tên tranh, điền từ, bốn ô cuối bài
    const keys = [...html.matchAll(/data-write="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(4 + 1 + book.quiz.situations.length + book.quiz.pictures.length + book.quiz.fills.length + 4);
    expect(html).not.toMatch(/<div class="ruled">|<div class="own">(?:<p>[^<]*<\/p>)?<div><\/div>/);

    const reading = readingPages(book, qr).join("");
    expect([...reading.matchAll(/data-write="/g)].length).toBe(keys.length);
    expect(reading).not.toMatch(/data-write="[^"]+"><i>/);
    expect(html).toMatch(/<span class="for-print">write your own sentence[^<]*<\/span><span class="for-screen">type your own sentence/);
  });

  it("bốn trang của một thành ngữ không trang nào dùng lại tranh của trang khác, kể cả khi chưa có tranh riêng (thầy 05/12)", () => {
    for (const doc of [html, drawnHtml]) {
      const pages = doc.split('<section class="page ').slice(1);
      for (const film of ["bai001a", "bai001b", "bai001c", "bai001d"]) {
        const first = pages.findIndex((p) => p.includes(`data-video="${film}"`));
        // ink-N.webp là chính bức N.webp đã làm trắng nền, nên tính là một
        const art = pages.slice(first, first + 4).flatMap((p) => [...p.matchAll(/src="assets\/(?:ink-)?([^"]+)\.(?:webp|jpg)"/g)].map((m) => m[1]!));
        expect(art, film).toEqual([...new Set(art)]);
      }
    }
  });

  it("số trang chia hết cho 4 để đóng sách được", () => {
    expect(sections.length).toBe(36);
  });

  it("mục lục chỉ đúng số trang", () => {
    const contents = [...html.matchAll(/<li class="[^"]*"><span>([^<]+)<\/span><i><\/i><b>(\d+)<\/b><\/li>/g)].map((m) => [m[1]!, +m[2]!] as const);
    expect(contents.length).toBeGreaterThanOrEqual(11);
    for (const [title, page] of contents) {
      const heading = title.replace(/^Lesson 1: /, "");
      expect(sections[page - 1], `${title} → trang ${page}`).toContain(`data-title="${heading}"`);
    }
  });

  it("mỗi thành ngữ có bốn trang liền nhau: tranh phim, cách dùng, tranh chuyện, chuyện", () => {
    for (const [n, film] of ["bai001a", "bai001b", "bai001c", "bai001d"].entries()) {
      const first = pageWith(`data-video="${film}"`);
      expect(first % 2, "tranh phim nằm trang trái").toBe(0);
      expect(sections[first - 1]).toContain(`data-code="ei1${"abcd"[n]}"`);
      expect(sections[first + 1]).toContain("story-plate");
      expect(sections[first + 2]).toContain("The story behind it");
    }
  });

  it("trang phim (thầy 05/12): phần thiết kế ở trên, ô phim ở giữa, mã QR của phim ngay dưới (chỉ bản in); trang cách dùng không còn mã", () => {
    for (const [n, film] of ["bai001a", "bai001b", "bai001c", "bai001d"].entries()) {
      // ảnh chờ là khung hình đủ trên dưới của cảnh quay; bấm thì phim chạy ngay tại khung
      expect(html).toContain(`<figure class="still mid" data-video="${film}" data-onpage><img src="assets/phim-${film}.jpg" alt="">`);
      const at = pageWith(`data-video="${film}"`) - 1;
      const page = sections[at]!;
      expect(page.match(/<figure/g)).toHaveLength(1);
      const order = ['class="crest"', 'class="still mid"', 'class="motto"', `data-code="ei1${"abcd"[n]}"`, "Tap the picture"].map((mark) => page.indexOf(mark));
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
    for (const [n, numeral] of ["I", "II", "III", "IV"].entries()) {
      const first = pageWith(`data-video="bai001${"abcd"[n]}"`);
      expect(sections[first - 1]).toContain(`<p class="numeral">${numeral}</p>`);
      expect(sections[first - 1]!.match(/<svg class="corners"/g)).toHaveLength(1);
      expect(sections[first]).toMatch(/<ul class="examples"><li><svg class="bullet"/);
    }
  });

  it("chữ «Links on page …» trỏ đúng trang có mã nguồn của thành ngữ đó", () => {
    const refs = [...html.matchAll(/Links on page (\d+)/g)].map((m) => +m[1]!);
    const actual = book.lesson.idioms.map((i) => pageWith(`href="${i.origin.sources[0]!.url.replace(/&/g, "&amp;")}"`));
    expect(refs).toEqual(actual);
    expect(html).toContain(`listed on pages ${actual[0]} and ${actual[3]}.`);
  });

  it("không trang nào quá 4 mã QR (thầy 05/12: trang nhiều mã, quét mã này lại nhầm ra mã bên cạnh)", () => {
    const counts = sections.map((s) => s.match(/<(?:div|span) class="qr-code">/g)?.length ?? 0);
    expect(counts.map((n, i) => [i + 1, n]).filter(([, n]) => n! > 4)).toEqual([]);
  });

  it("nguồn trải trên hai trang đối nhau: mỗi trang hai thành ngữ, mỗi mã một khối riêng, trang phải khép sách", () => {
    const at = pageWith(`data-title="Where the stories come from"`);
    expect(at % 2).toBe(0);
    const [left, right] = [sections[at - 1]!, sections[at]!];
    const links = (page: string) => [...page.matchAll(/<a class="source" href="/g)].length;
    const per = book.lesson.idioms.map((i) => i.origin.sources.length);
    expect([links(left), links(right)]).toEqual([per[0]! + per[1]!, per[2]! + per[3]!]);
    expect(right).toContain("The end of the sample");
    expect(right).toContain("art-slumber.webp");
    expect(left).not.toContain("The end of the sample");
    const css = readFileSync(join(__dirname, "book.css"), "utf8");
    expect(css).toMatch(/^\.sources \{[^}]*column-gap: 16mm;/m);
    expect(css).toMatch(/^\.source \{[^}]*flex-direction: column;/m);
    expect(css).toMatch(/^\.source \+ \.source \{[^}]*margin-top: 13mm;/m);
  });

  it("tranh vẽ riêng cho sách: trang nào dùng thì art.py có vẽ, art.py vẽ thì sách có dùng", () => {
    const drawn = [...readFileSync(join(__dirname, "art.py"), "utf8").matchAll(/^    "(\w+)": \("\d+:\d+"/gm)].map((m) => m[1]!);
    const used = [...drawnHtml.matchAll(/assets\/art-(\w+)\.webp/g)].map((m) => m[1]!);
    expect(new Set(used)).toEqual(new Set(drawn));
  });

  it("chưa có tranh riêng thì trang chuyện là trang trích dẫn, câu trích đúng nguyên văn trong truyện", () => {
    expect(html).not.toMatch(/art-(ensemble|frontis|newsboy|scribe|harbour|parade)\.webp/);
    const quotes = [...html.matchAll(/<blockquote class="pull"><p>([^<]+)<\/p>/g)].map((m) => m[1]!);
    expect(quotes.length).toBe(4);
    for (const [n, quote] of quotes.entries()) expect(book.lesson.idioms[n]!.origin.paragraphs.join(" ")).toContain(quote);
  });

  it("có tranh riêng thì trang chuyện dùng tranh", () => {
    expect(drawnHtml).not.toContain('class="pull"');
    expect(drawnHtml).toContain("art-newsboy.webp");
  });

  it("mọi mã QR in trong sách đều có đích trên web", () => {
    const codes = [...html.matchAll(/data-code="([a-z0-9]+)"/g)].map((m) => m[1]!);
    expect(new Set(codes)).toEqual(new Set(["ei", "ei0", "ei1", "ei1a", "ei1b", "ei1c", "ei1d", "ei1q"]));
    for (const code of codes) expect(bookLinkTarget(code)).not.toBeNull();
  });

  it("mỗi thành ngữ có phim bấm được trong sách lật", () => {
    for (const film of ["intro", "bai001a", "bai001b", "bai001c", "bai001d"]) expect(html).toContain(`data-video="${film}"`);
  });

  it("tô đậm thành ngữ trong ví dụ, kể cả khi đổi đại từ hay số nhiều", () => {
    expect(markIdiom("Her youngest grandson is the apple of her eye.", "the apple of one's eye")).toContain("<mark>the apple of her eye</mark>");
    expect(markIdiom("Don't let the kids turn into couch potatoes.", "couch potato")).toContain("<mark>couch potatoes</mark>");
    expect(markIdiom("Smart cookie appears in 1939.", "smart cookie")).toContain("<mark>Smart cookie</mark>");
  });

  it("chữ nhìn thấy không còn nháy thẳng hay gạch dài hở hai bên", () => {
    const text = html.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "\n").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    expect(text.match(/[^\n]*['"][^\n]*/g) ?? []).toEqual([]);
    expect(text).not.toContain(" — ");
  });

  it("mở sách: tranh đầu đối diện trang tên sách, sau đó là trang ghi chú xuất bản và mục lục", () => {
    expect(sections[1]).toMatch(/^left frontis/);
    expect(sections[2]).toMatch(/^right title-page/);
    expect(sections[3]).toMatch(/^left imprint/);
    expect(sections[3]).toContain("AI image and video tools");
    expect(sections[4]).toMatch(/^right contents-page/);
  });

  it("đầu trang chạy: trang chẵn mang tên sách, trang lẻ mang tên phần; mục lục không có", () => {
    for (const section of sections) {
      const head = section.match(/<header class="runhead">([^<]*)<\/header>/)?.[1];
      if (head && section.startsWith("left")) expect(head).toBe("English Idioms");
      if (head && section.startsWith("right")) expect(head).not.toBe("English Idioms");
    }
    expect(sections[4]).not.toContain("runhead");
  });

  it("không dùng dấu chấm giữa để nối thông tin", () => {
    expect(html).not.toContain(" · ");
  });
});

describe("bản đọc chữ lớn cho điện thoại", () => {
  const reading = readingPages(book, qr);
  const all = reading.join("\n");

  it("mỗi trang in có một bản đọc cùng số thứ tự", () => {
    expect(reading).toHaveLength(36);
    expect(reading[12]).toContain("Guess first");
    expect(reading.filter((page) => !page.trim())).toEqual([]);
  });

  it("bỏ đồ trang trí chỉ có nghĩa trên giấy: hoa văn SVG, mã QR, địa chỉ để gõ tay, đầu trang, số trang", () => {
    expect(all).not.toMatch(/<svg|qr-code|qr-url|class="runhead"|class="folio"|data-write="[^"]+"><i>/);
  });

  it("giữ nội dung và chỗ bấm: phim, quiz, ảnh, dấu câu cong", () => {
    for (const film of ["intro", "bai001a", "bai001b", "bai001c", "bai001d"]) expect(all).toContain(`data-video="${film}"`);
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
