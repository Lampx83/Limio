import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { festivePathPattern, HOLIDAY_EVENTS, isFestivePath, isXmasOn, isXmasPeriod, parseXmasMode } from "./season";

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

describe("các dịp lễ khác trong năm", () => {
  it("không có Noel, vì Noel đã có giao diện riêng", () => {
    expect(HOLIDAY_EVENTS).toEqual(["tet", "8-3", "2-9", "trung-thu", "20-11"]);
  });
  it("mã dịp lễ đều có trong public/le-hoi.js", () => {
    const js = readFileSync(join(process.cwd(), "public/le-hoi.js"), "utf8");
    for (const id of HOLIDAY_EVENTS) expect(js).toContain(`{ id: "${id}", when:`);
  });
  it("dịp nào cũng có đủ hình riêng của Limio: xe lăn ngang, vật treo, cảnh thiệp, lời chúc hai thứ tiếng", () => {
    const w: { LE_HOI_RIENG?: (l: unknown) => Record<string, Record<string, unknown>> } = {};
    new Function("window", readFileSync(join(process.cwd(), "public/le-hoi-rieng.js"), "utf8"))(w);
    const art = w.LE_HOI_RIENG!({ f: (n: number) => n });
    expect(Object.keys(art)).toEqual(["chung", ...HOLIDAY_EVENTS]);
    expect(art.chung!.garland).toBe(false);
    for (const id of HOLIDAY_EVENTS) {
      const e = art[id]!;
      expect((e.lop as { kieu: string }[]).map((l) => l.kieu)).toEqual(["bay", "gan"]);
      expect([typeof e.orn, typeof e.scene]).toEqual(["function", "function"]);
      for (const t of [e.vi, e.en] as { h: string; p: string }[]) expect(t.h && t.p).toBeTruthy();
    }
  });
  it("mẫu đường dẫn khớp đúng danh sách isFestivePath", () => {
    const re = new RegExp(festivePathPattern(""), "i");
    for (const p of ["/", "/signin", "/catalog", "/tournaments", "/me/dashboard"]) expect(re.test(p)).toBe(true);
    for (const p of ["/catalog/hsk-1", "/learn/toan-10/lessons/abc", "/exam/ABC123", "/thi/x", "/instructor/courses/1", "/me"])
      expect(re.test(p)).toBe(false);
  });
  it("tính cả tiền tố khi web chạy dưới basePath", () => {
    const re = new RegExp(festivePathPattern("/limio"), "i");
    for (const p of ["/limio", "/limio/", "/limio/catalog"]) expect(re.test(p)).toBe(true);
    for (const p of ["/", "/catalog", "/limio/learn/x"]) expect(re.test(p)).toBe(false);
  });
});
