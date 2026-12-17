import { describe, expect, it } from "vitest";
import { assertValid } from "../validate";
import { ledgerFromHskRows, type HskRow } from "./hsk";

const rows: HskRow[] = [
  { course: "hsk-1-goc", lessonTitle: "Bài 1", lessonId: "id-a", lessonOrder: 1, terms: ["你好", " 谢谢 ", "", "你好"] },
  { course: "hsk-1-goc", lessonTitle: "Bài 2", lessonId: "id-b", lessonOrder: 2, terms: ["你好", "再见"] },
  { course: "hsk-2-goc", lessonTitle: "Bài 1", lessonId: "id-c", lessonOrder: 1, terms: ["已经"] },
];

describe("ledgerFromHskRows", () => {
  it("mỗi từ là một đơn vị dù lặp, và nằm ở Lesson đầu tiên có nó", () => {
    const l = ledgerFromHskRows(rows);
    assertValid(l);
    expect(l.nuclei.map((n) => n.key)).toEqual(["你好", "谢谢", "再见", "已经"]);
    expect(l.placements.find((p) => p.nucleusKey === "你好")).toEqual({ lessonCode: "hsk1-id-a", nucleusKey: "你好", position: 1 });
    expect(l.placements.filter((p) => p.lessonCode === "hsk1-id-a").map((p) => p.position)).toEqual([1, 2]);
  });

  it("mỗi khoá là một Book, không có Collection, có thứ tự cấp", () => {
    const l = ledgerFromHskRows(rows);
    expect(l.groups.filter((g) => g.tier === "book").map((g) => [g.code, g.title])).toEqual([["hsk1", "HSK 1"], ["hsk2", "HSK 2"]]);
    expect(l.groups.some((g) => g.tier === "collection")).toBe(false);
    expect(l.relations.some((r) => r.fromCode === "hsk1" && r.toCode === "hsk2")).toBe(true);
  });

  it("bài không có mục ngữ pháp thì không có đơn vị grammar, không bịa", () => {
    const l = ledgerFromHskRows(rows);
    expect(l.nuclei.some((n) => n.kind === "grammar")).toBe(false);
  });

  it("mỗi điểm ngữ pháp là một đơn vị grammar: nhãn lấy từ tiêu đề, bỏ số thứ tự, thẻ HTML và phiên âm ghép", () => {
    const l = ledgerFromHskRows([
      {
        course: "hsk-7-goc", lessonTitle: "Bài 1", lessonId: "id-g", lessonOrder: 1, terms: ["省得"],
        grammar: [
          '1. {{<span style="font-size:1.3em">省得</span>^shěng de}} / {{<span style="font-size:1.3em">免得</span>^miǎn de}} (Để khỏi, kẻo)',
          '2. Cấu trúc {{<span style="font-size:1.3em">越</span>^yuè}}<span style="font-size:1.3em">…</span>{{<span style="font-size:1.3em">越</span>^yuè}}<span style="font-size:1.3em">…</span> (Càng… càng…)',
        ],
      },
    ]);
    assertValid(l);
    const g = l.nuclei.filter((n) => n.kind === "grammar");
    expect(g.map((n) => n.label)).toEqual(["省得 / 免得 (Để khỏi, kẻo)", "Cấu trúc 越…越… (Càng… càng…)"]);
    expect(l.placements.filter((p) => p.lessonCode === "hsk7-id-g").map((p) => [p.nucleusKey, p.position])).toEqual([
      ["省得", 1],
      [g[0]!.key, 2],
      [g[1]!.key, 3],
    ]);
  });

  it("cùng một tiêu đề ngữ pháp ở hai bài là hai đơn vị riêng, và bài chỉ có ngữ pháp vẫn là Lesson", () => {
    const grammar = ["1. {{<span>把</span>^bǎ}} (câu chữ bả)"];
    const l = ledgerFromHskRows([
      { course: "hsk-5-goc", lessonTitle: "A", lessonId: "id-1", lessonOrder: 1, terms: ["x"], grammar },
      { course: "hsk-5-goc", lessonTitle: "B", lessonId: "id-2", lessonOrder: 2, terms: [], grammar },
    ]);
    assertValid(l);
    expect(l.nuclei.filter((n) => n.kind === "grammar")).toHaveLength(2);
    expect(l.groups.some((g) => g.code === "hsk5-id-2")).toBe(true);
    expect(l.placements.filter((p) => p.lessonCode === "hsk5-id-2").map((p) => p.position)).toEqual([1]);
  });

  it("tiêu đề ngữ pháp rỗng sau khi làm sạch thì bỏ qua", () => {
    const l = ledgerFromHskRows([{ course: "hsk-5-goc", lessonTitle: "A", lessonId: "id-1", lessonOrder: 1, terms: ["x"], grammar: ["3. <span></span>"] }]);
    expect(l.nuclei.some((n) => n.kind === "grammar")).toBe(false);
  });

  it("khoá không phải hsk-N-goc thì báo lỗi chứ không bỏ qua im lặng", () => {
    expect(() => ledgerFromHskRows([{ course: "hsk-3-bai-1-8-vi", lessonTitle: "x", lessonId: "id-z", lessonOrder: 1, terms: ["a"] }])).toThrow(/hsk-3-bai-1-8-vi/);
  });

  it("mã Lesson gắn với id bài web nên không dịch khi có bài mới chen vào trước", () => {
    const before = ledgerFromHskRows(rows);
    const inserted = ledgerFromHskRows([
      { course: "hsk-1-goc", lessonTitle: "Bài mới", lessonId: "id-new", lessonOrder: 1, terms: ["新"] },
      ...rows.slice(0, 2).map((r) => ({ ...r, lessonOrder: r.lessonOrder + 1 })),
      rows[2]!,
    ]);
    for (const code of ["hsk1-id-a", "hsk1-id-b"]) {
      expect(before.placements.some((p) => p.lessonCode === code)).toBe(true);
      expect(inserted.placements.filter((p) => p.lessonCode === code)).toEqual(before.placements.filter((p) => p.lessonCode === code));
    }
  });

  it("bài có terms null (khối từ vựng không có từ nào) không làm script chết", () => {
    const l = ledgerFromHskRows([{ course: "hsk-1-goc", lessonTitle: "Rỗng", lessonId: "id-r", lessonOrder: 1, terms: null as unknown as string[] }]);
    expect(l.nuclei).toEqual([]);
    expect(l.groups.some((g) => g.code === "hsk1-id-r")).toBe(true);
  });
});
