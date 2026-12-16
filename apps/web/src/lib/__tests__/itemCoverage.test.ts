import { describe, expect, it } from "vitest";
import { coverage, hasField, ITEM_FIELDS } from "../itemCoverage";

describe("mỗi mục có gì", () => {
  const words = [
    { term: "a", meaning: "x", example: "e", audioUrl: "/a.mp3" },
    { term: "b", meaning: "y", example: " ", reading: "bi" },
  ];

  it("chuỗi trống hay toàn dấu cách là chưa có", () => {
    expect(hasField(words[1]!, "example")).toBe(false);
    expect(hasField(words[0]!, "meaning")).toBe(true);
  });

  it("đếm từng thứ trên số mục", () => {
    const by = Object.fromEntries(coverage(words).map((c) => [c.field.key, c]));
    expect(by.meaning).toMatchObject({ have: 2, total: 2, used: true });
    expect(by.audioUrl).toMatchObject({ have: 1, total: 2, used: true });
    expect(by.reading).toMatchObject({ have: 1, used: true });
  });

  it("thứ chưa mục nào có thì used = false, để trang ghi «chưa có mục nào»", () => {
    const by = Object.fromEntries(coverage(words).map((c) => [c.field.key, c]));
    expect(by.imageUrl).toMatchObject({ have: 0, used: false });
  });

  it("không có mục nào thì không chia cho 0", () => {
    expect(coverage([]).every((c) => c.have === 0 && c.total === 0 && !c.used)).toBe(true);
    expect(coverage([])).toHaveLength(ITEM_FIELDS.length);
  });
});
