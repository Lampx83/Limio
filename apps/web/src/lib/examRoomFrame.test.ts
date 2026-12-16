import { describe, expect, it } from "vitest";
import { groupRailItems, practiceRailItems, railItemLabel, shouldUseRoomFrame, type RailItem } from "./examRoomFrame";

/** docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md — AC1, AC2, AC7. */

const item = (n: number, group: string, over: Partial<RailItem> = {}): RailItem => ({
  questionId: `q${n}`,
  displayNumber: n,
  group,
  groupLabel: `Nhóm ${group}`,
  answered: false,
  active: false,
  flagged: false,
  ...over,
});

describe("shouldUseRoomFrame", () => {
  it("chỉ bật cho đề thi thử, không cho thi thật, khảo sát hay bản thử của giáo viên", () => {
    expect(shouldUseRoomFrame({})).toBe(false);
    expect(shouldUseRoomFrame({ mock: {} })).toBe(true);
    expect(shouldUseRoomFrame({ mock: {}, preview: true })).toBe(false);
    expect(shouldUseRoomFrame({ mock: {}, survey: true })).toBe(false);
    expect(shouldUseRoomFrame({ mock: undefined })).toBe(false);
  });
});

describe("groupRailItems", () => {
  it("đề rỗng → không nhóm nào", () => {
    expect(groupRailItems([])).toEqual([]);
  });
  it("giữ thứ tự xuất hiện của nhóm và của câu", () => {
    const g = groupRailItems([item(1, "a"), item(2, "a"), item(3, "b"), item(4, "a")]);
    expect(g.map((x) => x.key)).toEqual(["a", "b"]);
    expect(g[0]!.items.map((i) => i.displayNumber)).toEqual([1, 2, 4]);
    expect(g[1]!.label).toBe("Nhóm b");
  });
  it("đề một đoạn mang cả phần vẫn ra đúng một nhóm đủ câu", () => {
    const many = Array.from({ length: 30 }, (_, i) => item(i + 1, "passage:p1"));
    const g = groupRailItems(many);
    expect(g).toHaveLength(1);
    expect(g[0]!.items).toHaveLength(30);
  });
});

describe("railItemLabel", () => {
  it("nói đủ trạng thái bằng chữ, không chỉ bằng màu", () => {
    expect(railItemLabel({ displayNumber: 3, answered: false, flagged: false, active: false })).toBe("Câu 3 — chưa trả lời");
    expect(railItemLabel({ displayNumber: 7, answered: true, flagged: true, active: true })).toBe("Câu 7 — đã trả lời, đã đánh dấu, đang làm");
  });
  it("câu đã đánh dấu nhưng chưa trả lời có cả hai trạng thái", () => {
    const l = railItemLabel({ displayNumber: 5, answered: false, flagged: true, active: false });
    expect(l).toContain("chưa trả lời");
    expect(l).toContain("đã đánh dấu");
  });
});

describe("practiceRailItems", () => {
  const questions = [
    { id: "a", passageId: "p1", sectionTitle: "Nghe" },
    { id: "b", passageId: "p1", sectionTitle: "Nghe" },
    { id: "c", passageId: null, sectionTitle: "Đọc" },
  ];
  const passages = [{ id: "p1", title: "Đoạn 1" }];
  it("nhóm theo đoạn, câu độc lập nhóm theo tên phần; đánh số liên tục", () => {
    const items = practiceRailItems({ questions, passages, answeredIds: new Set(["a"]), activeIds: new Set(["b"]), flags: new Set(["c"]) });
    expect(items.map((i) => [i.displayNumber, i.group, i.groupLabel])).toEqual([
      [1, "passage:p1", "Đoạn 1"],
      [2, "passage:p1", "Đoạn 1"],
      [3, "section:Đọc", "Đọc"],
    ]);
    expect(items.map((i) => i.answered)).toEqual([true, false, false]);
    expect(items.map((i) => i.active)).toEqual([false, true, false]);
    expect(items.map((i) => i.flagged)).toEqual([false, false, true]);
  });
});
