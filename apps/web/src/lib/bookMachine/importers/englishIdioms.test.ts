import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { assertValid } from "../validate";
import { ledgerFromIdiomSyllabus, type IdiomSyllabus } from "./englishIdioms";

function syllabus(counts: number[]): IdiomSyllabus {
  return {
    lessons: counts.map((count, i) => ({
      n: i + 1,
      title: `Lesson title ${i + 1}`,
      family: i % 2 ? "effort" : "health",
      idioms: Array.from({ length: count }, (_, j) => ({ id: `x${i + 1}-${j + 1}`, i: `idiom ${i + 1}.${j + 1}`, m: `meaning ${j + 1}`, level: 1 })),
    })),
  };
}

describe("ledgerFromIdiomSyllabus", () => {
  it("chia Book 5 bài, phần dư thành Book riêng không có Collection", () => {
    const l = ledgerFromIdiomSyllabus(syllabus([6, 6, 6, 6, 6, 6, 4]), { "1": "Everyday Favorites" });
    const books = l.groups.filter((g) => g.tier === "book");
    expect(books.map((b) => b.title)).toEqual(["Everyday Favorites", "Book 2"]);
    expect(l.groups.filter((g) => g.parentCode === "b2" && g.tier === "lesson")).toHaveLength(2);
    expect(books[0]!.parentCode).toBe("c1");
    expect(books[1]!.parentCode).toBeNull();
    expect(l.groups.filter((g) => g.tier === "collection")).toHaveLength(1);
  });

  it("một Lesson thừa đúng 1 bài thì nhập vào Book trước", () => {
    const l = ledgerFromIdiomSyllabus(syllabus(Array(11).fill(6)), {});
    const books = l.groups.filter((g) => g.tier === "book");
    expect(books).toHaveLength(2);
    expect(l.groups.filter((g) => g.parentCode === "b1")).toHaveLength(5);
    expect(l.groups.filter((g) => g.parentCode === "b2")).toHaveLength(6);
  });

  it("không bịa quan hệ ôn lại, chỉ có thứ tự", () => {
    const l = ledgerFromIdiomSyllabus(syllabus([6, 6, 6, 6, 6, 6]), {});
    expect(l.relations.some((r) => r.kind === "review_of")).toBe(false);
    expect(l.relations.filter((r) => r.kind === "sequence" && r.fromCode.startsWith("l"))).toHaveLength(5);
    expect(l.gaps.join(" ")).toContain("chưa có dữ liệu");
  });

  it("label và data lấy đúng từ đề cương", () => {
    const l = ledgerFromIdiomSyllabus(syllabus([2]), {});
    expect(l.nuclei[0]).toEqual({ key: "x1-1", kind: "idiom", label: "idiom 1.1", data: { meaning: "meaning 1", level: 1, family: "health", qq: null } });
    expect(l.placements.map((p) => [p.lessonCode, p.nucleusKey, p.position])).toEqual([["l1", "x1-1", 1], ["l1", "x1-2", 2]]);
    assertValid(l);
  });

  it("thành ngữ trùng id ở hai Lesson bị bắt, không im lặng nhập một bản", () => {
    const s = syllabus([2, 2]);
    s.lessons[1]!.idioms[0]!.id = "x1-1";
    expect(() => assertValid(ledgerFromIdiomSyllabus(s, {}))).toThrow(/lặp/);
  });

  it("dữ liệu thật: 1059 hạt nhân, 177 Lesson, 36 Book, 7 Collection, Book 36 có 2 bài và đứng ngoài Collection", () => {
    const dir = resolve(__dirname, "../../../../scripts/content/english-idioms/syllabus");
    const real = JSON.parse(readFileSync(resolve(dir, "syllabus.json"), "utf8")) as IdiomSyllabus;
    const names = JSON.parse(readFileSync(resolve(dir, "module_names.json"), "utf8")) as Record<string, string>;
    const l = ledgerFromIdiomSyllabus(real, names);
    assertValid(l);
    expect(l.nuclei).toHaveLength(1059);
    expect(l.groups.filter((g) => g.tier === "lesson")).toHaveLength(177);
    expect(l.groups.filter((g) => g.tier === "book")).toHaveLength(36);
    expect(l.groups.filter((g) => g.tier === "collection")).toHaveLength(7);
    const b36 = l.groups.find((g) => g.code === "b36")!;
    expect(b36.parentCode).toBeNull();
    expect(l.groups.filter((g) => g.parentCode === "b36")).toHaveLength(2);
    expect(b36.title).toBe(names["36"]);
  });
});
