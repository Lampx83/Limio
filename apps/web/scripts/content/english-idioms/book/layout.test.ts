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
      expect(sections[first]).toContain(`data-code="ei1${"abcd"[n]}"`);
      expect(sections[first + 1]).toContain("story-plate");
      expect(sections[first + 2]).toContain("The story behind it");
    }
  });

  it("mỗi thành ngữ chỉ một ô phim trên trang tranh: khung trên chiếu cả phim, hình nghĩa chỉ là tranh", () => {
    const skins = [...readFileSync(join(__dirname, "../templates/rosie.js"), "utf8").matchAll(/^    view: \[([\d, ]+)\]/gm)].map((m) => m[1]!.split(",").map(Number).join(" "));
    expect(skins).toHaveLength(4);
    for (const [n, film] of ["bai001a", "bai001b", "bai001c", "bai001d"].entries()) {
      // vùng hình trong khung phim (bỏ hai dải đen trên dưới) lấy đúng theo khuôn phim
      expect(html).toContain(`<figure class="still top" data-video="${film}" data-view="${skins[n]}">`);
      expect(html).toMatch(/<figure class="still bottom"><img/);
    }
    expect(html).not.toMatch(/data-(from|to)=/);
  });

  it("chế bản trang trí: trang tranh mang số chương La Mã và khung có hoa thị góc, ví dụ đầu dòng bằng hoạ tiết của thành ngữ", () => {
    for (const [n, numeral] of ["I", "II", "III", "IV"].entries()) {
      const first = pageWith(`data-video="bai001${"abcd"[n]}"`);
      expect(sections[first - 1]).toContain(`<p class="numeral">${numeral}</p>`);
      expect(sections[first - 1]!.match(/<svg class="corners"/g)).toHaveLength(2);
      expect(sections[first]).toMatch(/<ul class="examples"><li><svg class="bullet"/);
    }
  });

  it("chữ «Links on page …» trỏ đúng trang nguồn", () => {
    const sources = pageWith(`data-title="Where the stories come from"`);
    const refs = [...html.matchAll(/Links on page (\d+)/g)].map((m) => +m[1]!);
    expect(refs).toEqual([sources, sources, sources, sources]);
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
    expect(all).not.toMatch(/<svg|qr-code|qr-url|class="runhead"|class="folio"|class="ruled"/);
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
