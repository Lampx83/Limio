import { describe, expect, it } from "vitest";
import { courseSkin, weekGauge, weekNumber } from "./courseSkin";

const mod = (ids: string[], isHidden = false, hiddenIds: string[] = []) => ({ isHidden, lessons: ids.map((id) => ({ id, isHidden: hiddenIds.includes(id) })) });

describe("courseSkin (AC1)", () => {
  it("chỉ khoá đã khai mới có giao diện riêng", () => {
    expect(courseSkin("english-for-automotive-technicians")).toBe("workshop");
    expect(courseSkin("hsk-4-goc")).toBeNull();
    expect(courseSkin("constructor")).toBeNull();
  });
});

describe("weekNumber (AC4)", () => {
  it("lấy số tuần từ tên chương", () => {
    expect(weekNumber("Tuần 4: Under the bonnet (Khoang động cơ)")).toBe(4);
    expect(weekNumber("Tuần 10")).toBe(10);
    expect(weekNumber("Unit 4")).toBeNull();
  });
});

describe("weekGauge (AC3)", () => {
  const ms = [mod(["a", "b"]), mod(["x"], true), mod(["c", "d", "e", "f"]), mod(["g", "h"], false, ["h"])];
  it("chưa học: kim ở 0, tuần 1; bỏ chương và bài ẩn", () => {
    expect(weekGauge(ms, new Set(), null)).toEqual({ weeks: 3, value: 0, week: 1, done: 0, total: 7 });
  });
  it("xong tuần 1 và một phần tư tuần 2: 1,25", () => {
    expect(weekGauge(ms, new Set(["a", "b", "c", "x"]), "d")).toEqual({ weeks: 3, value: 1.25, week: 2, done: 3, total: 7 });
  });
  it("học hết: kim ở vạch cuối", () => {
    expect(weekGauge(ms, new Set(["a", "b", "c", "d", "e", "f", "g"]), null)).toMatchObject({ value: 3, week: 3, done: 7 });
  });
  it("khoá dưới hai chương: không vẽ", () => {
    expect(weekGauge([mod(["a"])], new Set(), null)).toBeNull();
  });
});
