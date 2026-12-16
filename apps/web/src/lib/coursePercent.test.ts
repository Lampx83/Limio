import { describe, expect, it } from "vitest";
import { coursePercents } from "./coursePercent";
import type { LessonRow } from "./courseMaterials";

const has = (on: string[]) => Object.fromEntries(["chu", "tu", "am", "baitap", "tranh", "phim"].map((k) => [k, on.includes(k)])) as LessonRow["has"];
const row = (courseSlug: string, on: string[]) => ({ courseSlug, moduleTitle: "M", moduleOrder: 1, lessonId: courseSlug + on.join(), lessonTitle: "B", lessonOrder: 1, has: has(on) });

const courses = [
  { id: "idioms", slug: "english-idioms" },
  { id: "hsk1", slug: "hsk-1-goc" },
  { id: "khac", slug: "toan-9" },
];
const rows = [row("english-idioms", ["chu"]), row("hsk-1-goc", ["chu", "tu", "am"]), row("hsk-1-goc", ["baitap"])];

describe("phần trăm biên soạn của từng khoá", () => {
  const percents = coursePercents(courses, rows, [
    { courses: "^english-idioms$", wholeCourse: true, pct: 29 },
    { courses: "^hsk-", wholeCourse: false, pct: 49 },
  ]);

  it("giáo trình nằm gọn trong một khoá thì lấy số của giáo trình", () => {
    expect(percents.idioms).toBe(29);
  });

  it("giáo trình nhiều khoá thì mỗi khoá tính theo bài của nó, bài kiểm tra không tính là thiếu", () => {
    // bài 1: 3/6; bài 2 chỉ có bài tập: 1/1 → 4/7
    expect(percents.hsk1).toBe(57);
  });

  it("khoá ngoài giáo trình và không đang tạo thì không có số", () => {
    expect(percents.khac).toBeUndefined();
  });
});
