import { describe, expect, it } from "vitest";
import { KINDS, kindOf } from "./kinds";

describe("kinds", () => {
  it("idiom có đúng 14 thành phần như thành ngữ English Idioms đang có", () => {
    expect(kindOf("idiom").components.map((c) => c.key)).toEqual([
      "meaning", "ipa", "audio", "examples", "tip", "origin", "origin_picture", "ink_picture", "film", "short", "quiz", "review_card", "web", "flipbook",
    ]);
  });

  it("mọi needs trỏ tới thành phần có thật, đứng trước nó, nên không có vòng", () => {
    for (const k of Object.values(KINDS)) {
      const seen = new Set<string>();
      const keys = new Set(k.components.map((c) => c.key));
      for (const c of k.components) {
        for (const n of c.needs) {
          expect(keys.has(n), `${k.key}.${c.key} cần ${n} không có`).toBe(true);
          expect(seen.has(n), `${k.key}.${c.key} cần ${n} đứng sau nó`).toBe(true);
        }
        seen.add(c.key);
      }
    }
  });

  it("thành phần đo được trong database khai measure đúng ComponentKey", () => {
    const m = Object.fromEntries(kindOf("idiom").components.filter((c) => c.measure).map((c) => [c.key, c.measure]));
    expect(m).toEqual({ web: "chu", audio: "am", quiz: "baitap", ink_picture: "tranh", film: "phim" });
  });

  it("flipbook thuộc tầng book, film thuộc tầng nucleus", () => {
    const byKey = Object.fromEntries(kindOf("idiom").components.map((c) => [c.key, c.tier]));
    expect(byKey.flipbook).toBe("book");
    expect(byKey.film).toBe("nucleus");
  });
});
