import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.SITE_URL = "https://limio.vn";
});
const m = vi.hoisted(() => ({ book: vi.fn() }));
vi.mock("@/lib/idiomsBooksData", () => ({ getIdiomsBook: m.book }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

import BookPage, { generateMetadata as bookMeta } from "./[book]/page";
import IdiomPage, { generateMetadata as idiomMeta } from "./[book]/[idiom]/page";
import type { IdiomsBook } from "@/lib/idiomsBookSeo";

const idiom = (anchor: string, name: string, over = {}) => ({
  anchor, name, ipa: "/x/", meaning: `meaning of ${name}`, examples: [`I say ${name} often.`, `Say ${name} twice.`],
  picture: "/api/lesson-media/images/p.webp", audio: null, film: null, register: "informal", tip: "Say it slowly.",
  origin: { title: "Old days", paragraphs: ["It began long ago."], sources: [{ name: "Wiktionary", url: "https://en.wiktionary.org/wiki/x" }] }, ...over,
});
const BOOK: IdiomsBook = {
  n: 2, title: "Out and About", updatedAt: "2026-12-12T00:00:00.000Z",
  lessons: [
    { lesson: 6, lessonId: "l6", title: "Lesson 6 · Shopping", updatedAt: "2026-12-10T00:00:00.000Z", idioms: [idiom("muc-1-foot-the-bill", "foot the bill"), idiom("muc-2-go-dutch", "go Dutch", { origin: null, tip: null })] },
    { lesson: 7, lessonId: "l7", title: "Lesson 7 · Gossip", updatedAt: "2026-12-12T00:00:00.000Z", idioms: [idiom("muc-1-the-rumor-mill", "the rumor mill")] },
  ],
};
const html = async (el: Promise<React.ReactElement>) => renderToStaticMarkup(await el);

describe("trang Book công khai", () => {
  beforeEach(() => m.book.mockReset().mockResolvedValue(BOOK));

  it("có h1, chữ thật của mọi cụm (nghĩa, phiên âm, ví dụ), liên kết sang trang cụm, Book trước/sau, mọi Book", async () => {
    const out = await html(BookPage({ params: Promise.resolve({ book: "book-2" }) }));
    expect(out).toContain("<h1");
    expect(out).toContain("English Idioms Book 2: Out and About");
    for (const t of ["foot the bill", "go Dutch", "the rumor mill", "meaning of go Dutch", "I say the rumor mill often."]) expect(out).toContain(t);
    expect(out).toContain('href="/english-idioms/book-2/foot-the-bill"');
    expect(out).toContain('href="/english-idioms/book-1"');
    expect(out).toContain('href="/english-idioms/book-3"');
    expect(out).toContain('href="/english-idioms/book-36"');
    expect(out).toContain('alt="Cover of English Idioms Book 2: Out and About');
    expect(out).toContain("3 everyday English idioms in 2 short lessons");
  });

  it("nút đọc sách lật là nofollow (cần tài khoản), JSON-LD BreadcrumbList + Book có mặt", async () => {
    const out = await html(BookPage({ params: Promise.resolve({ book: "book-2" }) }));
    expect(out).toMatch(/<a[^>]*href="\/read\/english-idioms-2"[^>]*rel="nofollow"|<a[^>]*rel="nofollow"[^>]*href="\/read\/english-idioms-2"/);
    expect(out).toContain('"@type":"BreadcrumbList"');
    expect(out).toContain('"@type":"Book"');
  });

  it("Book không có (số lạ, hoặc khoá chưa đăng) → 404 và metadata noindex", async () => {
    await expect(BookPage({ params: Promise.resolve({ book: "book-99" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    m.book.mockResolvedValue(null);
    await expect(BookPage({ params: Promise.resolve({ book: "book-2" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect((await bookMeta({ params: Promise.resolve({ book: "book-2" }) })).robots).toMatchObject({ index: false });
  });
});

describe("trang thành ngữ công khai", () => {
  beforeEach(() => m.book.mockReset().mockResolvedValue(BOOK));
  const params = (idiom: string) => ({ params: Promise.resolve({ book: "book-2", idiom }) });

  it("nghĩa, ví dụ, nguồn gốc, mẹo, nguồn tham khảo; liên kết về Book, cụm trước/sau", async () => {
    const out = await html(IdiomPage(params("go-dutch")));
    expect(out).toContain("<h1");
    for (const t of ["go Dutch", "meaning of go Dutch", "I say go Dutch often."]) expect(out).toContain(t);
    expect(out).toContain('href="/english-idioms/book-2/foot-the-bill"');
    expect(out).toContain('href="/english-idioms/book-2/the-rumor-mill"');
    expect(out).toContain('href="/english-idioms/book-2"');
    expect(out).toContain('"@type":"DefinedTerm"');
    expect(out).not.toContain("Behind the words"); // cụm này không có chuyện nguồn gốc

    const withOrigin = await html(IdiomPage(params("foot-the-bill")));
    expect(withOrigin).toContain("Behind the words: Old days");
    expect(withOrigin).toContain("It began long ago.");
    expect(withOrigin).toContain('href="https://en.wiktionary.org/wiki/x"');
    expect(withOrigin).toContain("Say it slowly.");
  });

  it("cụm không có trong Book → 404 và metadata noindex", async () => {
    await expect(IdiomPage(params("khong-co"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect((await idiomMeta(params("khong-co"))).robots).toMatchObject({ index: false });
    expect(String((await idiomMeta(params("go-dutch"))).title)).toBe("go Dutch – meaning and example sentences");
  });
});
