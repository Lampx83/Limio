import { describe, expect, it } from "vitest";
import { isFestivePath, isXmasOn, isXmasPeriod, parseXmasMode } from "./season";

describe("isXmasPeriod", () => {
  it.each([
    ["2026-12-14T23:59:59+07:00", false],
    ["2026-12-15T00:00:00+07:00", true],
    ["2026-12-25T12:00:00+07:00", true],
    ["2027-01-01T23:59:59+07:00", true],
    ["2027-01-02T00:00:00+07:00", false],
    ["2027-07-01T12:00:00+07:00", false],
  ])("%s → %s (giờ Việt Nam)", (iso, expected) => {
    expect(isXmasPeriod(new Date(iso))).toBe(expected);
  });
});

describe("isXmasOn", () => {
  const summer = new Date("2027-07-01T12:00:00+07:00");
  const xmas = new Date("2026-12-25T12:00:00+07:00");
  it("admin bật hoặc tắt thì thắng ngày tháng", () => {
    expect(isXmasOn("on", summer)).toBe(true);
    expect(isXmasOn("off", xmas)).toBe(false);
  });
  it("chưa cài đặt hoặc giá trị lạ thì tự động theo ngày", () => {
    expect(parseXmasMode(null)).toBe("auto");
    expect(parseXmasMode("linh tinh")).toBe("auto");
    expect(isXmasOn("auto", xmas)).toBe(true);
    expect(isXmasOn("auto", summer)).toBe(false);
  });
});

describe("isFestivePath", () => {
  it("có tuyết ở trang chủ và trang tổng quan", () => {
    for (const p of ["/", "/signin", "/catalog", "/me/dashboard", "/instructor/dashboard"]) expect(isFestivePath(p)).toBe(true);
  });
  it("không có tuyết ở trang học, thi, soạn bài", () => {
    for (const p of ["/learn/toan-10/lessons/abc", "/exam/ABC123", "/exam-take/x", "/thi/x", "/instructor/courses/1", "/instructor/limio-live/1/present"])
      expect(isFestivePath(p)).toBe(false);
  });
});
