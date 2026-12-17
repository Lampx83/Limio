import { describe, expect, it } from "vitest";
import { coverageForLessons, idiomLessonMatch } from "./coverage";
import type { LessonRow } from "../courseMaterials";
import type { Ledger } from "./types";

const ledger: Ledger = {
  seriesKey: "english-idioms",
  title: "English Idioms",
  nuclei: [],
  groups: [
    { code: "b1", tier: "book", title: "Everyday Favorites", orderIndex: 1, parentCode: null },
    { code: "l1", tier: "lesson", title: "Working Hard and Taking It Easy", orderIndex: 1, parentCode: "b1" },
    { code: "l2", tier: "lesson", title: "When Learning Gets Tough", orderIndex: 2, parentCode: "b1" },
  ],
  placements: [],
  relations: [],
  gaps: [],
};

const row = (lessonTitle: string, has: Partial<LessonRow["has"]>, moduleTitle = "Book 1: Everyday Favorites"): LessonRow => ({
  courseSlug: "english-idioms",
  moduleTitle,
  moduleOrder: 1,
  lessonId: lessonTitle,
  lessonTitle,
  lessonOrder: 1,
  has: { chu: false, tu: false, am: false, baitap: false, tranh: false, phim: false, ...has },
});

const rows = [
  row("Lesson 1 · Working Hard and Taking It Easy", { chu: true, tu: true, am: true }),
  row("Lesson 2 · When Learning Gets Tough", { chu: true }),
  row("Start here · How to learn idioms on your own", { chu: true }),
  row("Book 1 review", { baitap: true }),
];

describe("idiomLessonMatch", () => {
  it("khớp tiêu đề Lesson sau dấu « · », không khớp bài mở đầu hay bài ôn", () => {
    const l1 = ledger.groups[1]!;
    expect(idiomLessonMatch(l1, rows[0]!)).toBe(true);
    expect(idiomLessonMatch(l1, rows[1]!)).toBe(false);
    expect(idiomLessonMatch(l1, rows[2]!)).toBe(false);
    expect(idiomLessonMatch(l1, rows[3]!)).toBe(false);
  });

  it("bỏ qua khác biệt hoa thường và khoảng trắng thừa", () => {
    const l1 = ledger.groups[1]!;
    expect(idiomLessonMatch(l1, row("Lesson 1 ·  working hard and taking it easy ", {}))).toBe(true);
  });
});

describe("coverageForLessons", () => {
  const result = coverageForLessons(ledger, rows, idiomLessonMatch);

  it("mỗi Lesson của sổ cái lấy có/thiếu từ bài web khớp nó", () => {
    expect(result.lessons).toEqual([
      { lessonCode: "l1", webLesson: "Lesson 1 · Working Hard and Taking It Easy", have: { chu: true, tu: true, am: true, baitap: false, tranh: false, phim: false } },
      { lessonCode: "l2", webLesson: "Lesson 2 · When Learning Gets Tough", have: { chu: true, tu: false, am: false, baitap: false, tranh: false, phim: false } },
    ]);
  });

  it("bài web không khớp Lesson nào được báo, không bị lờ", () => {
    expect(result.unmatchedWeb).toEqual(["Book 1: Everyday Favorites / Start here · How to learn idioms on your own", "Book 1: Everyday Favorites / Book 1 review"]);
    expect(result.unmatchedLedger).toEqual([]);
  });

  it("Lesson của sổ cái không có bài web thì webLesson null và chưa đo", () => {
    const more: Ledger = { ...ledger, groups: [...ledger.groups, { code: "l3", tier: "lesson", title: "Chỉ có trong sổ cái", orderIndex: 3, parentCode: "b1" }] };
    const r = coverageForLessons(more, rows, idiomLessonMatch);
    expect(r.unmatchedLedger).toEqual(["l3"]);
    expect(r.lessons.find((l) => l.lessonCode === "l3")).toEqual({ lessonCode: "l3", webLesson: null, have: {} });
  });
});
