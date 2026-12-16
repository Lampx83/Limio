import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDIOMS_BOOK_TITLES, IDIOMS_COPY, IDIOMS_COVER_ART, idiomsCoverArt, idiomsCoverPage, IDIOMS_LANDING_LANGUAGES, idiomsCollections, idiomsLandingPath, idiomsReadPath, idiomsShelfGroups, resolveIdiomsLang } from "./idiomsLanding";

describe("tranh bìa trên kệ", () => {
  it("Book nào được khai có tranh bìa thì tệp tranh có thật trong public, Book 1 dùng bìa riêng nên không khai", () => {
    expect([...IDIOMS_COVER_ART].length).toBeGreaterThan(0);
    for (const n of IDIOMS_COVER_ART) {
      const url = idiomsCoverArt(n);
      expect(url, `Book ${n}`).toMatch(/^\/brand\/idioms\/covers\/book-\d+-v\d+\.webp$/);
      expect(existsSync(join(process.cwd(), "public", url!)), `thiếu tệp ${url}`).toBe(true);
    }
    expect(idiomsCoverArt(1)).toBeNull();
  });
});

describe("bìa sách thật trên kệ", () => {
  it("Book 2–36 đã dựng sách lật: kệ dùng ảnh trang bìa, tệp có thật; Book 1 và Book chưa dựng thì không", () => {
    for (let n = 2; n <= 36; n++) {
      const url = idiomsCoverPage(n);
      expect(url, `Book ${n}`).toBe(`/brand/idioms/covers/page-${n}-v1.jpg`);
      expect(existsSync(join(process.cwd(), "public", url!)), `thiếu tệp ${url}`).toBe(true);
    }
    expect([idiomsCoverPage(1), idiomsCoverPage(37)]).toEqual([null, null]);
  });
});

describe("idiomsLanding", () => {
  it("hai ngôn ngữ có đủ cùng các mục, không mục nào trống", () => {
    const shape = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
    expect(shape(IDIOMS_COPY.vi)).toEqual(shape(IDIOMS_COPY.en));
    const empties: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (typeof v === "string") { if (!v.trim()) empties.push(path); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, `${path}.${k}`));
    };
    walk(IDIOMS_COPY, "copy");
    expect(empties).toEqual([]);
  });
  it("ba bước, sáu mục trong Book ở cả hai ngôn ngữ", () => {
    for (const l of ["en", "vi"] as const) {
      expect(IDIOMS_COPY[l].inside).toHaveLength(6);
    }
  });
  it("chỉ 'vi' mới đổi sang tiếng Việt", () => {
    expect(resolveIdiomsLang("vi")).toBe("vi");
    expect(resolveIdiomsLang(["vi", "en"])).toBe("vi");
    expect(resolveIdiomsLang("fr")).toBe("en");
    expect(resolveIdiomsLang(undefined)).toBe("en");
  });
});

describe("idiomsLanding — Collection", () => {
  it("35 Book chia thành 7 Collection, mỗi bộ 5 cuốn, số Book chạy liền", () => {
    const cs = idiomsCollections();
    expect(IDIOMS_BOOK_TITLES).toHaveLength(35);
    expect(cs.map((c) => [c.first, c.last])).toEqual([[1, 5], [6, 10], [11, 15], [16, 20], [21, 25], [26, 30], [31, 35]]);
    expect(cs[0]!.books[0]).toEqual({ n: 1, name: "Everyday Favorites" });
  });
});

describe("idiomsLanding — nhóm Extra", () => {
  it("từ Book 36 là nhóm Extra, đứng sau bảy Collection, không gọi là Collection 8", () => {
    const shelf = idiomsShelfGroups();
    expect(shelf).toHaveLength(8);
    expect(shelf.slice(0, 7)).toEqual(idiomsCollections());
    expect(shelf[7]).toEqual({ n: 8, first: 36, last: 36, extra: true, books: [{ n: 36, name: "Extra" }] });
  });
});

describe("idiomsLanding — SEO", () => {
  it("mỗi bản ngôn ngữ một URL riêng, hreflang trỏ đúng", () => {
    expect(idiomsLandingPath("en")).toBe("/english-idioms");
    expect(idiomsLandingPath("vi")).toBe("/english-idioms?lang=vi");
    expect(IDIOMS_LANDING_LANGUAGES).toEqual({ en: "/english-idioms", vi: "/english-idioms?lang=vi", "x-default": "/english-idioms" });
  });
  it("tiêu đề ≤ 52 ký tự (còn chỗ cho ' | Limio'), mô tả ≤ 160 và có từ khoá", () => {
    for (const l of ["en", "vi"] as const) {
      expect(IDIOMS_COPY[l].metaTitle.length).toBeLessThanOrEqual(52);
      expect(IDIOMS_COPY[l].metaDescription.length).toBeLessThanOrEqual(160);
    }
    expect(IDIOMS_COPY.en.metaTitle.toLowerCase()).toContain("english idioms");
    expect(IDIOMS_COPY.vi.metaTitle.toLowerCase()).toContain("thành ngữ tiếng anh");
  });
});

describe("idiomsLanding — phông chữ", () => {
  it("không trang thành ngữ nào dùng phông làm vỡ dấu tiếng Việt", () => {
    for (const file of ["IdiomsLanding", "IdiomsShelf", "VietnameseIdiomsLanding", "IdiomsFamily", "IdiomsDemos", "IdiomsMotion", "IdiomsRosieTech"]) {
      expect(readFileSync(join(__dirname, "../components", `${file}.tsx`), "utf8"), file).not.toMatch(/Iowan|Palatino|Book Antiqua|Charter/);
    }
  });
});

describe("idiomsLanding — mở đọc mọi Book (thầy 16/12/2026: «đưa lên web đi»)", () => {
  it("Book 1 ở đường cũ, Book n ở /read/english-idioms-n", () => {
    expect(idiomsReadPath(1)).toBe("/read/english-idioms");
    expect(idiomsReadPath(2)).toBe("/read/english-idioms-2");
    expect(idiomsReadPath(36)).toBe("/read/english-idioms-36");
  });

  it("kệ có nút đọc đúng số Book, và lời dẫn không còn hứa «các Book tiếp theo»", () => {
    expect(IDIOMS_COPY.en.readNth.replace("{n}", "7")).toBe("Read Book 7");
    expect(IDIOMS_COPY.vi.readNth.replace("{n}", "7")).toBe("Đọc Book 7");
    expect(IDIOMS_COPY.en.booksSub).not.toMatch(/on the way/);
    expect(IDIOMS_COPY.vi.booksSub).not.toMatch(/đang được làm/);
  });
});
