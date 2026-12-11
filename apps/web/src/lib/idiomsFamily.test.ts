import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDIOMS_CAST, idiomsFamilyImg, pickIdiomsFamily } from "./idiomsFamily";
import { IDIOMS_COPY } from "./idiomsLanding";

/** Dãy «ngẫu nhiên» lặp lại được, để test không lúc đạt lúc trượt. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
const TRIALS = Array.from({ length: 200 }, (_, i) => pickIdiomsFamily(seeded(i * 7919 + 1)));

describe("Meet Rosie's family — mỗi lần vào một nhóm khác", () => {
  it("Rosie luôn đứng đầu, sau đó 7 người khác nhau", () => {
    for (const group of TRIALS) {
      expect(group).toHaveLength(8);
      expect(group[0]!.id).toBe("rosie");
      expect(new Set(group.map((m) => m.id)).size).toBe(8);
    }
  });

  it("7 người sau xếp theo số lần xuất hiện trong cả bộ, nhiều trước ít sau", () => {
    for (const group of TRIALS) {
      const counts = group.slice(1).map((m) => IDIOMS_CAST[m.id]!.stories);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
    }
  });

  it("ai có video cũng có lúc được hiện, và hình lấy ở nhiều Book khác nhau", () => {
    const seen = new Set(TRIALS.flatMap((g) => g.map((m) => m.id)));
    expect(seen).toEqual(new Set(Object.keys(IDIOMS_CAST)));
    const rosieBooks = new Set(TRIALS.map((g) => g[0]!.book));
    expect(rosieBooks).toEqual(new Set(Object.keys(IDIOMS_CAST.rosie!.books).map(Number)));
    expect(TRIALS.some((g) => new Set(g.map((m) => m.book)).size > 1)).toBe(true);
  });

  it("chỉ lấy người có video: mọi hình và clip có thể được chọn đều có tệp thật", () => {
    const dir = join(__dirname, "../../public/brand/idioms");
    const missing: string[] = [];
    for (const [id, who] of Object.entries(IDIOMS_CAST)) {
      expect(Object.keys(who.books).length).toBeGreaterThan(0);
      for (const book of Object.keys(who.books).map(Number)) {
        const img = idiomsFamilyImg(id, book);
        const clips = pickIdiomsFamily(() => 0, 99).find((m) => m.id === id)!.clips;
        const files = [`family-${img}-live.jpg`, `family-${img}.mp4`];
        if (book === 1) for (let n = 2; n <= clips; n++) files.push(`family-${img}-${n}.mp4`);
        missing.push(...files.filter((f) => !existsSync(join(dir, f))));
      }
    }
    expect(missing).toEqual([]);
  });

  it("ai cũng có tiểu sử ở cả hai ngôn ngữ", () => {
    const ids = Object.keys(IDIOMS_CAST).sort();
    for (const lang of ["en", "vi"] as const) {
      expect(IDIOMS_COPY[lang].family.map((m) => m.id).sort()).toEqual(ids);
      for (const m of IDIOMS_COPY[lang].family) {
        for (const text of [m.name, m.role, m.age, m.about, m.loves, ...m.traits]) expect(text.trim()).not.toBe("");
      }
    }
  });
});
