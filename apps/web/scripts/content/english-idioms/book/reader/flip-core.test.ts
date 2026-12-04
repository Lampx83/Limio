import { describe, expect, it } from "vitest";
import "./flip-core.js";

type Spread = { left: number | null; right: number | null };
const core = (globalThis as unknown as { FlipCore: any }).FlipCore;

describe("toán lật trang của sách lật", () => {
  it("hai trang mở: bìa đứng một mình, rồi từng đôi chẵn–lẻ, bìa sau đứng một mình", () => {
    const spreads: Spread[] = core.spreads(24, false);
    expect(spreads).toHaveLength(13);
    expect(spreads[0]).toEqual({ left: null, right: 1 });
    expect(spreads[1]).toEqual({ left: 2, right: 3 });
    expect(spreads[6]).toEqual({ left: 12, right: 13 });
    expect(spreads[12]).toEqual({ left: 24, right: null });
  });

  it("màn hẹp: mỗi lần một trang", () => {
    const spreads: Spread[] = core.spreads(24, true);
    expect(spreads).toHaveLength(24);
    expect(spreads[11]).toEqual({ left: null, right: 12 });
  });

  it("đổi qua lại giữa hai chế độ vẫn đứng đúng trang", () => {
    expect(core.spreadOf(core.spreads(24, false), 13)).toBe(6);
    expect(core.spreadOf(core.spreads(24, true), 13)).toBe(12);
    expect(core.spreadOf(core.spreads(24, false), 99)).toBe(0);
  });

  it("trang giấy nằm phẳng ở hai đầu và cong ở giữa, mép ngoài đi sau gáy", () => {
    expect(core.angles(0, 12, 50).every((a: number) => Math.abs(a) < 1e-9)).toBe(true);
    expect(core.angles(1, 12, 50).every((a: number) => Math.abs(a - 180) < 1e-9)).toBe(true);
    const mid: number[] = core.angles(0.5, 12, 50);
    expect(mid[0]!).toBeGreaterThan(mid[11]!);
    for (let i = 1; i < mid.length; i++) expect(mid[i]!).toBeLessThan(mid[i - 1]!);
    for (const a of [...core.angles(0.05, 12, 50), ...core.angles(0.95, 12, 50)]) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(180);
    }
  });

  it("bìa cứng không cong", () => {
    expect(core.angles(0.5, 1, 0)).toEqual([90]);
  });

  it("kéo bằng tay: tiến độ theo quãng kéo, thả ra thì đi tiếp hay quay về", () => {
    expect(core.dragProgress(0, 400)).toBe(0);
    expect(core.dragProgress(300, 400)).toBeCloseTo(0.5);
    expect(core.dragProgress(5000, 400)).toBe(1);
    expect(core.settle(0.7, 0)).toBe(1);
    expect(core.settle(0.2, 0)).toBe(0);
    expect(core.settle(0.15, 0.9)).toBe(1);
    expect(core.settle(0.8, -0.9)).toBe(0);
  });

  it("ghi nhãn trang đang mở", () => {
    expect(core.label({ left: 12, right: 13 }, 24)).toBe("Pages 12–13 of 24");
    expect(core.label({ left: null, right: 1 }, 24)).toBe("Cover");
    expect(core.label({ left: 24, right: null }, 24)).toBe("Back cover");
    expect(core.label({ left: null, right: 7 }, 24)).toBe("Page 7 of 24");
  });

  it("chấm câu điền từ: không kể hoa thường, dấu cách, dấu chấm", () => {
    expect(core.sameWord(" Cookie. ", "cookie")).toBe(true);
    expect(core.sameWord("cookies", "cookie")).toBe(false);
    expect(core.sameWord("", "eye")).toBe(false);
  });
});
