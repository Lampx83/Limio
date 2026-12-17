import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { assertValid } from "../validate";
import { ledgerFromVietnameseBook1, type VietnameseBook1 } from "./vietnameseIdioms";

const fixture: VietnameseBook1 = {
  idioms: [
    { n: 1, lesson: 1, lesson_name: "Nồi nước dùng", idiom: "Có công mài sắt", type: "TgN", meaning_vi: "Kiên trì", meaning_en: "Perseverance", source: { status: "chua_xac_minh" }, confidence: "cao" },
    { n: 2, lesson: 1, lesson_name: "Nồi nước dùng", idiom: "Cháy nhà ra mặt chuột", type: "TN", meaning_vi: "Lộ ra", source: null },
    { n: 3, lesson: 2, lesson_name: "Gánh hàng rong", idiom: "Nước chảy đá mòn", type: "TN", meaning_vi: "Bền bỉ" },
  ],
};

describe("ledgerFromVietnameseBook1", () => {
  it("1 Book, mỗi giá trị lesson là một Lesson, mỗi cụm là một hạt nhân", () => {
    const l = ledgerFromVietnameseBook1(fixture);
    assertValid(l);
    expect(l.seriesKey).toBe("vietnamese-idioms");
    expect(l.groups.filter((g) => g.tier === "book")).toHaveLength(1);
    expect(l.groups.filter((g) => g.tier === "lesson").map((g) => [g.code, g.title])).toEqual([["l1", "Nồi nước dùng"], ["l2", "Gánh hàng rong"]]);
    expect(l.nuclei.map((n) => n.key)).toEqual(["1", "2", "3"]);
    expect(l.relations.filter((r) => r.kind === "sequence")).toEqual([
      { kind: "sequence", fromType: "group", fromCode: "l1", toType: "group", toCode: "l2", source: "thứ tự bài trong book1.json" },
    ]);
  });

  it("trạng thái nguồn đi theo hạt nhân đúng như dữ liệu, không bao giờ thành «đã xác minh»", () => {
    const l = ledgerFromVietnameseBook1(fixture);
    expect(l.nuclei.map((n) => n.data.sourceStatus)).toEqual(["chua_xac_minh", null, null]);
    expect(JSON.stringify(l)).not.toMatch(/da_xac_minh|đã xác minh/i);
  });

  it("ghi những chỗ chưa có dữ liệu", () => {
    const gaps = ledgerFromVietnameseBook1(fixture).gaps.join(" ");
    expect(gaps).toContain("12 Book");
    expect(gaps).toContain("Collection");
  });

  it("dữ liệu thật: 30 hạt nhân hợp lệ, lesson là số nguyên từ 1", () => {
    const real = JSON.parse(readFileSync(resolve(__dirname, "../../../../scripts/content/vietnamese-idioms/book1.json"), "utf8")) as VietnameseBook1;
    const l = ledgerFromVietnameseBook1(real);
    assertValid(l);
    expect(l.nuclei).toHaveLength(30);
    expect(real.idioms.every((i) => Number.isInteger(i.lesson) && i.lesson >= 1)).toBe(true);
    expect(l.nuclei.every((n) => n.data.sourceStatus === "chua_xac_minh" || n.data.sourceStatus === "khong_ro")).toBe(true);
  });
});
