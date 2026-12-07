import { describe, expect, it } from "vitest";
import { IDIOMS_BOOK_TITLES, IDIOMS_COPY, IDIOMS_LANDING_LANGUAGES, idiomsCollections, idiomsLandingPath, resolveIdiomsLang } from "./idiomsLanding";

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
      expect(IDIOMS_COPY[l].steps).toHaveLength(3);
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
  it("33 Book chia thành 7 Collection: sáu bộ 5 cuốn, bộ cuối 3 cuốn, số Book chạy liền", () => {
    const cs = idiomsCollections();
    expect(IDIOMS_BOOK_TITLES).toHaveLength(33);
    expect(cs.map((c) => [c.first, c.last])).toEqual([[1, 5], [6, 10], [11, 15], [16, 20], [21, 25], [26, 30], [31, 33]]);
    expect(cs[0]!.books[0]).toEqual({ n: 1, name: "Everyday Favorites" });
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
