import { describe, expect, it, vi } from "vitest";

// seo.ts đọc địa chỉ trang lúc nạp module nên phải đặt trước khi import
vi.hoisted(() => {
  process.env.SITE_URL = "https://limio.vn";
});

import { bookJsonLd, bookMetadata, endSentence, idiomJsonLd, idiomMetadata, type IdiomsBook } from "./idiomsBookSeo";
import type { BookIdiom } from "./idiomsBookParse";

const idiom = (over: Partial<BookIdiom>): BookIdiom => ({
  anchor: "muc-3-couch-potato",
  name: "couch potato",
  ipa: "/ˈkaʊtʃ pəˌteɪtoʊ/",
  meaning: "a person who spends a lot of time sitting and watching TV",
  examples: ["My brother is a couch potato on weekends.", "Don't be a couch potato; come out and play!"],
  picture: "/api/lesson-media/images/a.webp",
  audio: null,
  film: null,
  register: "informal · noun",
  tip: null,
  origin: { title: "Potatoes on a sofa", paragraphs: ["The phrase pictures someone as still as a potato."], sources: [] },
  ...over,
});

const book = (n: number, over: Partial<IdiomsBook> = {}): IdiomsBook => ({
  n,
  title: n === 1 ? "Everyday Favorites" : "Out and About",
  updatedAt: "2026-12-10T12:00:00.000Z",
  lessons: [
    { lesson: 1, lessonId: "l1", title: "Lesson 1 · Working Hard and Taking It Easy", updatedAt: "2026-12-10T12:00:00.000Z", idioms: [idiom({}), idiom({ anchor: "muc-4-take-it-easy", name: "take it easy" })] },
  ],
  ...over,
});

describe("trang Book", () => {
  it("title/description có từ khoá, canonical tự trỏ về mình, cho index, không hreflang (chỉ có bản tiếng Anh)", () => {
    const m = bookMetadata(book(1));
    expect(m.title).toBe("English Idioms Book 1: Everyday Favorites (2 idioms)");
    expect(String(m.description)).toContain("couch potato");
    expect(String(m.description).length).toBeLessThanOrEqual(160);
    expect(m.alternates?.canonical).toBe("https://limio.vn/english-idioms/book-1");
    expect(m.alternates?.languages).toBeUndefined();
    expect(m.robots).toMatchObject({ index: true, follow: true });
    expect(m.openGraph).toMatchObject({ url: "https://limio.vn/english-idioms/book-1", locale: "en_US" });
  });

  it("ảnh chia sẻ: Book 1 dùng bìa riêng, Book 2+ dùng trang bìa đã dựng", () => {
    expect(JSON.stringify(bookMetadata(book(1)).openGraph)).toContain("/brand/idioms/book1-cover-v2.jpg");
    expect(JSON.stringify(bookMetadata(book(2)).openGraph)).toContain("/brand/idioms/covers/page-2-v1.jpg");
  });

  it("JSON-LD: BreadcrumbList 3 cấp, Book thuộc khoá, ItemList đủ các cụm có URL riêng", () => {
    const graph = bookJsonLd(book(1)) as Array<Record<string, any>>;
    const crumbs = graph.find((g) => g["@type"] === "BreadcrumbList")!;
    expect(crumbs.itemListElement.map((i: any) => i.item)).toEqual(["https://limio.vn/", "https://limio.vn/english-idioms", "https://limio.vn/english-idioms/book-1"]);
    const b = graph.find((g) => g["@type"] === "Book")!;
    expect(b).toMatchObject({ name: "English Idioms Book 1: Everyday Favorites", inLanguage: "en", isAccessibleForFree: true, url: "https://limio.vn/english-idioms/book-1" });
    expect(b.isPartOf).toEqual({ "@id": "https://limio.vn/catalog/english-idioms#course" });
    const list = graph.find((g) => g["@type"] === "ItemList")!;
    expect(list.numberOfItems).toBe(2);
    expect(list.itemListElement[0]).toMatchObject({ position: 1, name: "couch potato", url: "https://limio.vn/english-idioms/book-1/couch-potato" });
  });
});

describe("trang thành ngữ", () => {
  const b = book(1);
  const x = b.lessons[0]!.idioms[0]!;

  it("chỉ hứa «origin» khi trang có mục nguồn gốc", () => {
    expect(idiomMetadata(b, idiom({ origin: null })).title).toBe("Couch potato: meaning and example sentences");
    expect(String(idiomMetadata(b, idiom({ origin: null })).description)).not.toContain("comes from");
    expect(String(idiomMetadata(b, idiom({ meaning: "very lazy", examples: ["He is one."] })).description)).toContain("See where the phrase comes from.");
  });

  it("title nói nghĩa, description có nghĩa và ví dụ đầu; canonical về chính trang", () => {
    const m = idiomMetadata(b, x);
    expect(m.title).toBe("Couch potato: meaning, origin and examples");
    expect(String(m.description)).toContain("a person who spends a lot of time sitting");
    expect(String(m.description).length).toBeLessThanOrEqual(160);
    expect(m.alternates?.canonical).toBe("https://limio.vn/english-idioms/book-1/couch-potato");
    expect(m.robots).toMatchObject({ index: true });
  });

  it("JSON-LD: DefinedTerm thuộc bộ từ của Book + BreadcrumbList 4 cấp", () => {
    const graph = idiomJsonLd(b, x) as Array<Record<string, any>>;
    const term = graph.find((g) => g["@type"] === "DefinedTerm")!;
    expect(term).toMatchObject({ name: "couch potato", description: x.meaning, inLanguage: "en", url: "https://limio.vn/english-idioms/book-1/couch-potato" });
    expect(term.inDefinedTermSet).toMatchObject({ "@type": "DefinedTermSet", url: "https://limio.vn/english-idioms/book-1" });
    const crumbs = graph.find((g) => g["@type"] === "BreadcrumbList")!;
    expect(crumbs.itemListElement).toHaveLength(4);
    expect(crumbs.itemListElement[3].name).toBe("couch potato");
  });

  it("nghĩa mở đầu «To …» hạ chữ hoa khi ghép vào câu; nghĩa đã có «?»/«!» không bị thêm dấu chấm", () => {
    expect(String(idiomMetadata(b, idiom({ meaning: "To save money for later" })).description)).toContain("means to save money for later.");
    expect(String(idiomMetadata(b, idiom({ meaning: "Is that so?" })).description)).toContain("means Is that so? Example");
    expect(endSentence("a cup of coffee")).toBe("a cup of coffee.");
    expect(endSentence("really?")).toBe("really?");
  });

  it("cắt description về ≤160 ký tự dù nghĩa và ví dụ dài", () => {
    const long = idiom({ meaning: "m ".repeat(120), examples: ["e ".repeat(120)] });
    expect(String(idiomMetadata(b, long).description).length).toBeLessThanOrEqual(160);
  });
});
