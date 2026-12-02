import { describe, expect, it } from "vitest";
import { daysLeftVn, pickDisplayPlan, shouldShowExpiryBanner } from "./planExpiry";

const now = new Date("2026-11-29T03:00:00Z");
const plus = (ms: number) => new Date(now.getTime() + ms);
const H = 3600_000;
const D = 24 * H;

describe("daysLeftVn", () => {
  it("đếm ngày lịch giờ VN, tối thiểu 1 khi còn hạn", () => {
    expect(daysLeftVn(plus(2 * H), now)).toBe(1);
    expect(daysLeftVn(plus(D), now)).toBe(1);
    expect(daysLeftVn(plus(D + H), now)).toBe(1);
    expect(daysLeftVn(plus(30 * D), now)).toBe(30);
    // 23:00 VN rồi 02:00 VN hôm sau: sang ngày lịch mới ⇒ 1
    expect(daysLeftVn(new Date("2026-11-29T19:00:00Z"), new Date("2026-11-29T16:30:00Z"))).toBe(1);
    // 01:00 VN 29/11 tới 23:00 VN 01/12 ⇒ 2 ngày lịch
    expect(daysLeftVn(new Date("2026-12-01T16:00:00Z"), new Date("2026-11-28T18:00:00Z"))).toBe(2);
  });
  it("đã hết hạn ⇒ 0", () => {
    expect(daysLeftVn(plus(-H), now)).toBe(0);
    expect(daysLeftVn(now, now)).toBe(0);
  });
});

describe("shouldShowExpiryBanner", () => {
  it("không gói ⇒ không hiện", () => expect(shouldShowExpiryBanner(null, now)).toBe(false));
  it("còn 30 ngày ⇒ hiện, 31 ngày ⇒ không", () => {
    expect(shouldShowExpiryBanner(plus(30 * D), now)).toBe(true);
    expect(shouldShowExpiryBanner(plus(31 * D), now)).toBe(false);
  });
  it("còn vài giờ ⇒ hiện; đã hết ⇒ không", () => {
    expect(shouldShowExpiryBanner(plus(3 * H), now)).toBe(true);
    expect(shouldShowExpiryBanner(plus(-H), now)).toBe(false);
  });
});

describe("pickDisplayPlan", () => {
  it("sortOrder cao nhất, hoà thì hết muộn hơn; rỗng ⇒ null", () => {
    expect(pickDisplayPlan([])).toBeNull();
    const a = { name: "Pro", sortOrder: 2, endsAt: plus(5 * D) };
    const b = { name: "Pro+", sortOrder: 3, endsAt: plus(2 * D) };
    const c = { name: "Pro+", sortOrder: 3, endsAt: plus(9 * D) };
    expect(pickDisplayPlan([a, b])).toBe(b);
    expect(pickDisplayPlan([a, b, c])).toBe(c);
  });
});
