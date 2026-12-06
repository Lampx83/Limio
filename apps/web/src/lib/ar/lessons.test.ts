import { describe, expect, it } from "vitest";
import { lensLessons } from "./lessons";
import targets from "./targets.json";

const TARGETS = [
  { lessonId: "l1", mind: "/ar/x/l1.mind", terms: ["couch potato", "lend a hand", "couch potato", "gone idiom"] },
  { lessonId: "hidden", mind: "/ar/x/h.mind", terms: ["x"] },
];
const LESSONS = [
  {
    id: "l1",
    title: "Lesson 1 · Working Hard",
    contentItems: [
      { type: "richtext", payload: { html: '<h3>1. couch potato</h3><video src="/api/lesson-media/videos/f.mp4"></video>' } },
      { type: "vocab_list", payload: { items: [{ id: "a", term: "Couch potato", meaning: "m1" }, { id: "b", term: "lend a hand", meaning: "m2" }] } },
    ],
  },
];

describe("bài hiện trên ống kính", () => {
  it("thẻ xếp đúng thứ tự tranh trong tệp nhận diện; tranh lặp dùng chung thẻ; tranh không còn thành ngữ là null", () => {
    const [only, ...rest] = lensLessons(TARGETS, LESSONS);
    expect(rest).toEqual([]);
    expect(only).toMatchObject({ lessonId: "l1", title: "Lesson 1", mind: "/ar/x/l1.mind" });
    expect(only!.cards.map((c) => c?.itemId ?? null)).toEqual(["a", "b", "a", null]);
    expect(only!.cards[0]!.film).toEqual({ src: "/api/lesson-media/videos/f.mp4" });
  });

  it("bài không còn thẻ nào khớp thì không hiện", () => {
    expect(lensLessons([{ lessonId: "l1", mind: "/m", terms: ["nope"] }], LESSONS)).toEqual([]);
  });

  it("tệp nhận diện khai trong targets.json đều có thật trong public", async () => {
    const { existsSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const all = Object.values(targets).flat();
    expect(all.length).toBeGreaterThan(0);
    for (const t of all) expect(existsSync(fileURLToPath(new URL(`../../../public${t.mind}`, import.meta.url))), t.mind).toBe(true);
  });
});
