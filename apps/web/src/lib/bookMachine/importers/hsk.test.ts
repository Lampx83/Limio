import { describe, expect, it } from "vitest";
import { assertValid } from "../validate";
import { ledgerFromHskRows, type HskRow } from "./hsk";

const rows: HskRow[] = [
  { course: "hsk-1-goc", lessonTitle: "Bài 1", lessonOrder: 1, terms: ["你好", " 谢谢 ", "", "你好"] },
  { course: "hsk-1-goc", lessonTitle: "Bài 2", lessonOrder: 2, terms: ["你好", "再见"] },
  { course: "hsk-2-goc", lessonTitle: "Bài 1", lessonOrder: 1, terms: ["已经"] },
];

describe("ledgerFromHskRows", () => {
  it("mỗi từ là một hạt nhân dù lặp, và nằm ở Lesson đầu tiên có nó", () => {
    const l = ledgerFromHskRows(rows);
    assertValid(l);
    expect(l.nuclei.map((n) => n.key)).toEqual(["你好", "谢谢", "再见", "已经"]);
    expect(l.placements.find((p) => p.nucleusKey === "你好")).toEqual({ lessonCode: "hsk1-1", nucleusKey: "你好", position: 1 });
    expect(l.placements.filter((p) => p.lessonCode === "hsk1-1").map((p) => p.position)).toEqual([1, 2]);
  });

  it("mỗi khoá là một Book, không có Collection, có thứ tự cấp", () => {
    const l = ledgerFromHskRows(rows);
    expect(l.groups.filter((g) => g.tier === "book").map((g) => [g.code, g.title])).toEqual([["hsk1", "HSK 1"], ["hsk2", "HSK 2"]]);
    expect(l.groups.some((g) => g.tier === "collection")).toBe(false);
    expect(l.relations.some((r) => r.fromCode === "hsk1" && r.toCode === "hsk2")).toBe(true);
  });

  it("không bịa ngữ pháp: có dòng gaps và không có hạt nhân grammar", () => {
    const l = ledgerFromHskRows(rows);
    expect(l.gaps.join(" ")).toContain("ngữ pháp");
    expect(l.nuclei.some((n) => n.kind === "grammar")).toBe(false);
  });

  it("khoá không phải hsk-N-goc thì báo lỗi chứ không bỏ qua im lặng", () => {
    expect(() => ledgerFromHskRows([{ course: "hsk-3-bai-1-8-vi", lessonTitle: "x", lessonOrder: 1, terms: ["a"] }])).toThrow(/hsk-3-bai-1-8-vi/);
  });
});
