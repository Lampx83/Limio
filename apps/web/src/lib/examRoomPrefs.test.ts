import { describe, expect, it } from "vitest";
import { readFlags, readFontSize, toggleFlag, writeFlags, writeFontSize, type StorageLike } from "./examRoomPrefs";

/** docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md — AC3 (★) và AC4 (cỡ chữ). */

function memory(): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k]! : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}
const broken: StorageLike = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

describe("cỡ chữ phòng thi", () => {
  it("mặc định Vừa khi không có storage, storage lỗi hoặc giá trị lạ", () => {
    expect(readFontSize(null)).toBe("md");
    expect(readFontSize(broken)).toBe("md");
    const s = memory();
    s.setItem("exam-room-font", "xl");
    expect(readFontSize(s)).toBe("md");
  });
  it("ghi rồi đọc lại đúng mức; ghi vào storage lỗi không ném", () => {
    const s = memory();
    writeFontSize(s, "lg");
    expect(readFontSize(s)).toBe("lg");
    expect(() => writeFontSize(broken, "sm")).not.toThrow();
    expect(() => writeFontSize(null, "sm")).not.toThrow();
  });
});

describe("đánh dấu ★", () => {
  it("JSON hỏng hoặc sai dạng thì chỉ giữ chuỗi hợp lệ, không ném", () => {
    const s = memory();
    s.setItem("exam-room-flags:a1", "{");
    expect([...readFlags(s, "a1")]).toEqual([]);
    s.setItem("exam-room-flags:a1", JSON.stringify([1, {}, "q1", "q2"]));
    expect([...readFlags(s, "a1")].sort()).toEqual(["q1", "q2"]);
    s.setItem("exam-room-flags:a1", JSON.stringify({ q1: true }));
    expect(readFlags(s, "a1").size).toBe(0);
    expect(readFlags(broken, "a1").size).toBe(0);
    expect(readFlags(null, "a1").size).toBe(0);
  });
  it("ghi theo từng lượt thi, lượt khác không thấy dấu", () => {
    const s = memory();
    writeFlags(s, "a1", new Set(["q1", "q3"]));
    expect([...readFlags(s, "a1")].sort()).toEqual(["q1", "q3"]);
    expect(readFlags(s, "a2").size).toBe(0);
    expect(() => writeFlags(broken, "a1", new Set(["q1"]))).not.toThrow();
  });
  it("toggleFlag thêm rồi bỏ và không sửa tập gốc", () => {
    const base = new Set<string>(["q1"]);
    const on = toggleFlag(base, "q2");
    expect([...on].sort()).toEqual(["q1", "q2"]);
    expect([...base]).toEqual(["q1"]);
    expect([...toggleFlag(on, "q1")]).toEqual(["q2"]);
  });
});
