import { describe, expect, it } from "vitest";
import { hasAnswer } from "./QuestionReviewSession";

describe("hasAnswer — khi nào cho bấm Kiểm tra", () => {
  it("chuỗi, số, mảng, ô kéo thả", () => {
    expect(hasAnswer(null)).toBe(false);
    expect(hasAnswer("")).toBe(false);
    expect(hasAnswer("  ")).toBe(false);
    expect(hasAnswer("你好")).toBe(true);
    expect(hasAnswer(0)).toBe(true);
    expect(hasAnswer(Number.NaN)).toBe(false);
    expect(hasAnswer([])).toBe(false);
    expect(hasAnswer(["a"])).toBe(true);
    expect(hasAnswer([{ leftId: "l", rightId: "r" }])).toBe(true);
    expect(hasAnswer({ tokens: {} })).toBe(false);
    expect(hasAnswer({ tokens: { "1": "x" } })).toBe(true);
  });
});
