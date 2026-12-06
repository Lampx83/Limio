import { describe, expect, it } from "vitest";
import { IDIOMS_COPY, resolveIdiomsLang } from "./idiomsLanding";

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
