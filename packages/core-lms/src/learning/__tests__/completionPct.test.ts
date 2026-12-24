import { describe, expect, it } from "vitest";
import { completionPct, hasStartedCourse } from "../completionPct";

describe("completionPct", () => {
  it("khoá nhiều bài: đã xong 1 bài thì không bị làm tròn về 0%", () => {
    expect(completionPct(1, 253)).toBe(1);
  });
  it("còn thiếu 1 bài thì chưa phải 100%", () => {
    expect(completionPct(252, 253)).toBe(99);
  });
  it("giữ nguyên cách làm tròn ở khoảng giữa và hai đầu", () => {
    expect([completionPct(0, 0), completionPct(0, 4), completionPct(1, 4), completionPct(1, 3), completionPct(4, 4)]).toEqual([0, 0, 25, 33, 100]);
  });
});

describe("hasStartedCourse", () => {
  it("chưa mở bài nào, chưa xong bài nào: chưa bắt đầu", () => {
    expect(hasStartedCourse({ completedLessons: 0, lastLessonId: null })).toBe(false);
  });
  it("đã mở bài mà chưa xong bài nào: đã bắt đầu", () => {
    expect(hasStartedCourse({ completedLessons: 0, lastLessonId: "l1" })).toBe(true);
  });
  it("đã xong một bài: đã bắt đầu", () => {
    expect(hasStartedCourse({ completedLessons: 1, lastLessonId: null })).toBe(true);
  });
});
