import { describe, expect, it } from "vitest";
import { assertValid, validateLedger } from "./validate";
import type { Ledger } from "./types";

function base(): Ledger {
  return {
    seriesKey: "demo",
    title: "Demo",
    nuclei: [
      { key: "a", kind: "idiom", label: "a", data: {} },
      { key: "b", kind: "idiom", label: "b", data: {} },
    ],
    groups: [
      { code: "c1", tier: "collection", title: "C1", orderIndex: 1, parentCode: null },
      { code: "b1", tier: "book", title: "B1", orderIndex: 1, parentCode: "c1" },
      { code: "l1", tier: "lesson", title: "L1", orderIndex: 1, parentCode: "b1" },
    ],
    placements: [
      { lessonCode: "l1", nucleusKey: "a", position: 1 },
      { lessonCode: "l1", nucleusKey: "b", position: 2 },
    ],
    relations: [],
    gaps: [],
  };
}

describe("validateLedger", () => {
  it("sổ cái hợp lệ không có lỗi", () => {
    expect(validateLedger(base())).toEqual([]);
  });

  it("nucleus key lặp thì báo", () => {
    const l = base();
    l.nuclei.push({ key: "a", kind: "idiom", label: "a lần hai", data: {} });
    expect(validateLedger(l).join("\n")).toMatch(/lặp.*a|a.*lặp/);
  });

  it("hạt nhân xếp ở hai Lesson thì báo", () => {
    const l = base();
    l.groups.push({ code: "l2", tier: "lesson", title: "L2", orderIndex: 2, parentCode: "b1" });
    l.placements.push({ lessonCode: "l2", nucleusKey: "a", position: 1 });
    expect(validateLedger(l).join("\n")).toContain("hai Lesson");
  });

  it("placement trỏ tới hạt nhân hoặc Lesson không có", () => {
    const l = base();
    l.placements.push({ lessonCode: "l9", nucleusKey: "zzz", position: 1 });
    expect(validateLedger(l).join("\n")).toContain("không có");
  });

  it("Book mà cha là Lesson thì báo sai tầng", () => {
    const l = base();
    l.groups[1]!.parentCode = "l1";
    expect(validateLedger(l).join("\n")).toContain("tầng");
  });

  it("position không liền từ 1 thì báo", () => {
    const l = base();
    l.placements[1]!.position = 4;
    expect(validateLedger(l).join("\n")).toContain("liền");
  });

  it("quan hệ sequence tạo vòng thì báo", () => {
    const l = base();
    l.groups.push({ code: "l2", tier: "lesson", title: "L2", orderIndex: 2, parentCode: "b1" });
    l.relations.push(
      { kind: "sequence", fromType: "group", fromCode: "l1", toType: "group", toCode: "l2", source: "test" },
      { kind: "sequence", fromType: "group", fromCode: "l2", toType: "group", toCode: "l1", source: "test" },
    );
    expect(validateLedger(l).join("\n")).toContain("vòng");
  });

  it("quan hệ trỏ tới mã không có thì báo", () => {
    const l = base();
    l.relations.push({ kind: "sequence", fromType: "group", fromCode: "l1", toType: "group", toCode: "l77", source: "test" });
    expect(validateLedger(l).join("\n")).toContain("không có");
  });

  it("assertValid ném khi có lỗi và im lặng khi không", () => {
    expect(() => assertValid(base())).not.toThrow();
    const l = base();
    l.placements[1]!.position = 4;
    expect(() => assertValid(l)).toThrow(/liền/);
  });

  it("Lesson không thuộc Book nào thì báo, vì trang cây sẽ không hiện nó", () => {
    const l = base();
    l.groups[2]!.parentCode = null;
    expect(validateLedger(l).join("\n")).toContain("phải thuộc một Book");
  });

  it("cùng một cặp (Lesson, hạt nhân) xếp hai lần thì báo", () => {
    const l = base();
    l.placements.push({ lessonCode: "l1", nucleusKey: "a", position: 3 });
    expect(validateLedger(l).join("\n")).toContain("hai lần");
  });
});
