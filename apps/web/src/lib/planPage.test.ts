import { describe, expect, it } from "vitest";
import { WIDER_PLAN_NOTE, buildComparisonRows, lastDayText, meterPercent, meterText, sourceText, trialNote, type PagePlan } from "./planPage";

const plans: PagePlan[] = [
  { key: "pro", name: "Pro", sortOrder: 2, entitlements: { "storage.mb": 5000, "ai_oral.monthly_attempts": 100 }, prices: [
    { id: "p-y", period: "year", amountVnd: 1200000 },
    { id: "p-m", period: "month", amountVnd: 120000 },
  ] },
  { key: "free", name: "Miễn phí", sortOrder: 1, entitlements: { "storage.mb": 500 }, prices: [] },
];

describe("buildComparisonRows", () => {
  it("sắp theo sortOrder và đánh dấu gói đang dùng", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: "free", purchasedPlanKeys: new Set(), gatewayConfigured: true });
    expect(rows.map((r) => r.key)).toEqual(["free", "pro"]);
    expect(rows[0]!.currentLabel).toBe("Đang dùng");
    expect(rows[1]!.currentLabel).toBeNull();
  });
  it("hạn mức: số theo vi-VN, thiếu thì Không giới hạn", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: null, purchasedPlanKeys: new Set(), gatewayConfigured: true });
    const pro = rows[1]!;
    expect(pro.limits.find((l) => l.key === "storage.mb")?.value).toBe((5000).toLocaleString("vi-VN"));
    expect(pro.limits.find((l) => l.key === "activity.max_responses")?.value).toBe("Không giới hạn");
  });
  it("nút Mua khi chưa có gói đã mua, tháng trước năm", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: null, purchasedPlanKeys: new Set(), gatewayConfigured: true });
    expect(rows[1]!.buttons.map((b) => b.label)).toEqual(["Mua 1 tháng", "Mua 1 năm"]);
  });
  it("nút Gia hạn khi đã có cùng gói đã mua", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: "pro", purchasedPlanKeys: new Set(["pro"]), gatewayConfigured: true });
    expect(rows[1]!.buttons.map((b) => b.label)).toEqual(["Gia hạn 1 tháng", "Gia hạn 1 năm"]);
  });
  it("cổng chưa cấu hình thì không có nút nhưng vẫn có giá", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: null, purchasedPlanKeys: new Set(), gatewayConfigured: false });
    expect(rows.every((r) => r.buttons.length === 0)).toBe(true);
    expect(rows[0]!.priceLines).toEqual(["Miễn phí"]);
    expect(rows[1]!.priceLines).toHaveLength(2);
    expect(rows[1]!.priceLines[0]).toContain("120.000");
    expect(rows[1]!.priceLines[0]).toContain("/ 1 tháng");
    expect(rows[1]!.priceLines[1]).toContain("/ 1 năm");
  });
  it("không có thuê bao nào ⇒ gói Miễn phí là Đang dùng", () => {
    const rows = buildComparisonRows({ plans, currentPlanKey: null, purchasedPlanKeys: new Set(), gatewayConfigured: true });
    expect(rows[0]!.currentLabel).toBe("Đang dùng");
    expect(rows[1]!.currentLabel).toBeNull();
  });
  it("gói đang dùng (không phải dùng thử) xếp trên ⇒ nhắc đã rộng hơn, vẫn có nút mua", () => {
    const rows = buildComparisonRows({
      plans,
      currentPlanKey: "org-contract",
      currentPaidSortOrder: 9,
      purchasedPlanKeys: new Set(),
      gatewayConfigured: true,
    });
    expect(rows[1]!.widerNote).toBe(WIDER_PLAN_NOTE);
    expect(rows[1]!.buttons).toHaveLength(2);
    // Gói không bán (Miễn phí) không cần câu nhắc.
    expect(rows[0]!.widerNote).toBeNull();
    // Đang dùng thử (không truyền sortOrder) ⇒ không nhắc.
    const trial = buildComparisonRows({ plans, currentPlanKey: "pro", purchasedPlanKeys: new Set(), gatewayConfigured: true });
    expect(trial.every((r) => r.widerNote === null)).toBe(true);
  });
});

describe("văn bản", () => {
  it("câu dùng thử có ngày", () => {
    expect(trialNote("28/02/2027")).toBe("Gói mua bây giờ sẽ bắt đầu khi hết dùng thử (dùng thử đến hết ngày 28/02/2027).");
  });
  it("ngày dùng cuối: hết lúc 00:00 giờ VN ⇒ hôm trước", () => {
    expect(lastDayText(new Date("2027-02-28T17:00:00Z"))).toBe("28/02/2027");
    expect(lastDayText(new Date("2026-12-29T03:00:00Z"))).toBe("29/12/2026");
  });
  it("nguồn gói", () => {
    expect(sourceText("individual")).toBe("Gói cá nhân");
    expect(sourceText("organization", "Trường A")).toBe("Gói do Trường A cung cấp");
  });
  it("thanh tiến độ", () => {
    expect(meterText(3, null)).toBe("3 / Không giới hạn");
    expect(meterPercent(50, 100)).toBe(50);
    expect(meterPercent(500, 100)).toBe(100);
    expect(meterPercent(5, null)).toBe(0);
  });
});
