import { describe, expect, it } from "vitest";
import { chartSegments, progressPoints } from "./listeningProgressView";

const lesson = (id: string, correct: number, total: number, state: "none" | "doing" | "done" = "done") => ({ contentItemId: id, title: id, cell: { state, steps: { done: 0, total: 20 }, first: { correct, total } } });

describe("biểu đồ tiến bộ luyện nghe", () => {
  it("tính phần trăm; bài chưa có kết quả không thành 0%", () => {
    const p = progressPoints([lesson("a", 1, 3), lesson("b", 0, 0, "none"), lesson("c", 0, 4, "doing")]);
    expect(p.map((x) => [x.number, x.percent, x.done])).toEqual([[1, 33, true], [2, null, false], [3, 0, false]]);
  });
  it("đường ngắt ở bài chưa có kết quả, điểm lẻ không thành đoạn", () => {
    expect(chartSegments(progressPoints([lesson("a", 1, 2), lesson("b", 1, 2), lesson("c", 0, 0), lesson("d", 1, 2), lesson("e", 0, 0), lesson("f", 1, 2), lesson("g", 2, 2)]))).toEqual([[0, 1], [5, 6]]);
  });
});
