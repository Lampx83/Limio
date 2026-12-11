import { describe, expect, it } from "vitest";
import { buildCourseBooks, lessonStates, mergeSteps, overall, stepsFromFlow, stepsFromBooks, type LessonRow } from "./courseMaterials";

const row = (courseSlug: string, moduleTitle: string, lessonId: string, has: Partial<LessonRow["has"]> = {}, moduleOrder = 0, lessonOrder = 0): LessonRow => ({
  courseSlug,
  moduleTitle,
  moduleOrder,
  lessonId,
  lessonTitle: lessonId,
  lessonOrder,
  has: { chu: false, tu: false, am: false, baitap: false, tranh: false, phim: false, ...has },
});

describe("buildCourseBooks", () => {
  it("gom bài thành Book theo cách đặt tên của từng giáo trình", () => {
    const rows = [
      row("english-idioms", "Book 2: Out and About", "e2", {}, 88),
      row("english-idioms", "Book 1: Everyday Favorites", "e1", {}, 87),
      row("vietnamese-idioms", "Book 1: Nhà Bống", "v1"),
      row("hsk-1-goc", "Chủ đề 1 · 你好", "h1"),
      row("tieng-anh-6-tap-1", "Unit 1 · My New School", "g1"),
    ];
    expect(buildCourseBooks("english-idioms", rows).map((b) => b.label)).toEqual(["Book 1", "Book 2"]);
    expect(buildCourseBooks("vietnamese-idioms", rows).map((b) => b.label)).toEqual(["Book 1"]);
    expect(buildCourseBooks("hsk", rows).map((b) => b.label)).toEqual(["HSK 1"]);
    expect(buildCourseBooks("english-global", rows).map((b) => b.label)).toEqual(["Lớp 6 · Tập 1"]);
  });

  it("HSK cấp đã tách quyển thì lấy các quyển, bỏ khoá gốc để không đếm đôi", () => {
    const rows = [row("hsk-4-goc", "Chủ đề 1", "goc"), row("hsk-4-quyen-2", "Chủ đề 6", "q2"), row("hsk-4-quyen-1", "Chủ đề 1", "q1")];
    const books = buildCourseBooks("hsk", rows);
    expect(books).toHaveLength(1);
    expect(books[0]!.lessons.map((l) => l.lessonId)).toEqual(["q1", "q2"]);
  });

  it("bỏ qua khoá không thuộc giáo trình (bản nháp, bản cũ, lớp riêng)", () => {
    const rows = [row("hsk-2-goc-ban-cu", "Chủ đề 1", "a"), row("hsk-3-bai-1-8-vi", "Bài 1", "b"), row("tieng-anh-6-tap-1-v1-20261129", "Unit 1", "c")];
    expect(buildCourseBooks("hsk", rows)).toEqual([]);
    expect(buildCourseBooks("english-global", rows)).toEqual([]);
  });
});

describe("lessonStates", () => {
  it("bài chỉ có bài tập (bài kiểm tra) thì không đòi tranh, phim, bài đọc", () => {
    expect(lessonStates(row("hsk-1-goc", "m", "t", { baitap: true }))).toEqual({ chu: "na", tu: "na", am: "na", baitap: "done", tranh: "na", phim: "na" });
  });
  it("bài thường thiếu gì thì ghi chưa có", () => {
    const s = lessonStates(row("hsk-1-goc", "m", "l", { chu: true, am: true }));
    expect(s.chu).toBe("done");
    expect(s.phim).toBe("todo");
  });
});

describe("overall", () => {
  const rows = [row("vietnamese-idioms", "Book 1: x", "a", { chu: true, tu: true, am: true, baitap: true, tranh: true, phim: true })];

  it("Book chưa có trên web tính là chưa làm", () => {
    const books = buildCourseBooks("vietnamese-idioms", rows);
    const r = overall(stepsFromBooks(books, 0, 10));
    // 1/10 Book đủ chữ, tranh, phim; chưa có sách lật
    expect(r.parts.map((p) => Math.round(100 * p.p!))).toEqual([10, 10, 10, 0]);
    expect(r.pct).toBe(8);
  });

  it("không biết kế hoạch bao nhiêu Book thì tính trên các Book đã có", () => {
    const books = buildCourseBooks("vietnamese-idioms", rows);
    expect(overall(stepsFromBooks(books, 1, undefined)).pct).toBe(100);
  });

  it("thiếu số liệu cả một phần thì không đưa ra con số tổng", () => {
    expect(overall(stepsFromFlow([{ k: "script", done: 1, total: 2, unit: "kịch bản" }])).pct).toBeNull();
  });

  it("số liệu của trang English Idioms ra đúng cách tính cũ", () => {
    const f = (k: string, done: number, total: number) => ({ k, done, total, unit: "" });
    const r = overall(stepsFromFlow([f("script", 100, 100), f("pictures", 50, 100), f("clips", 10, 100), f("flipbook", 0, 35), f("assemble", 1, 1)]));
    expect(r.pct).toBe(Math.round(15 * 1 + 15 * 0.5 + 50 * 0.1 + 20 * 0));
  });
});

describe("mergeSteps", () => {
  it("số máy báo lên thay bước cùng khoá, bước mới thêm vào", () => {
    const base = stepsFromBooks([], 0, 9);
    const merged = mergeSteps(base, [
      { key: "kem-sach", part: "kem", label: "Sách lật", done: 3, total: 9, unit: "Book" },
      { key: "kem-hat", part: "kem", label: "Bài hát", done: 1, total: 9, unit: "bài" },
    ]);
    expect(merged.find((s) => s.key === "kem-sach")!.done).toBe(3);
    expect(merged).toHaveLength(base.length + 1);
  });
  it("bỏ bước sai khuôn để một lần gửi hỏng không làm sập trang", () => {
    expect(mergeSteps([], [{ key: "x", part: "la", label: "?", done: 1, total: 1, unit: "" } as never, null as never])).toEqual([]);
  });
});
