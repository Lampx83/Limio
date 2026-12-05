import { beforeEach, describe, expect, it, vi } from "vitest";

const { planPriceFind, orderCreate, plansEnabled, getPlanSubjectKind } = vi.hoisted(() => ({
  planPriceFind: vi.fn(), orderCreate: vi.fn(), plansEnabled: vi.fn(), getPlanSubjectKind: vi.fn(),
}));

vi.mock("@feedbackme/db", () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
  prisma: { planPrice: { findUnique: planPriceFind }, order: { create: orderCreate } },
}));
vi.mock("@feedbackme/core-lms", () => ({ generatePaymentCode: () => "LMTEST000001", plansEnabled, getPlanSubjectKind }));
vi.mock("@/lib/sepayPg", () => ({
  getSepayPgConfig: async () => ({ cfg: true }),
  buildSepayPgCheckout: (_c: unknown, i: { description: string }) => ({ url: "https://pay", fields: [["d", i.description]] }),
}));

import { createSepayPgPayment } from "./sepayPgPayment";

const goodPrice = {
  id: "pp1", period: "month", amountVnd: 99000, active: true,
  plan: { name: "Gói Đặc Biệt", scope: "individual", isPublic: true, active: true },
};
const run = () => createSepayPgPayment({ userId: "u1", planPriceId: "pp1", origin: "https://limio.vn" });

describe("createSepayPgPayment với planPriceId", () => {
  beforeEach(() => {
    plansEnabled.mockReset().mockReturnValue(true);
    getPlanSubjectKind.mockReset().mockResolvedValue("teaching");
    planPriceFind.mockReset().mockResolvedValue(goodPrice);
    orderCreate.mockReset().mockResolvedValue({ id: "o1" });
  });

  it("tầng gói tắt → plans_disabled", async () => {
    plansEnabled.mockReturnValue(false);
    await expect(run()).rejects.toMatchObject({ code: "plans_disabled" });
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it("học viên → plan_not_purchasable", async () => {
    getPlanSubjectKind.mockResolvedValue("other");
    await expect(run()).rejects.toMatchObject({ code: "plan_not_purchasable" });
  });

  it.each([
    ["không có giá", null],
    ["giá tắt", { ...goodPrice, active: false }],
    ["gói ẩn", { ...goodPrice, plan: { ...goodPrice.plan, isPublic: false } }],
    ["gói tổ chức", { ...goodPrice, plan: { ...goodPrice.plan, scope: "organization" } }],
    ["gói tắt", { ...goodPrice, plan: { ...goodPrice.plan, active: false } }],
  ])("%s → plan_price_not_found", async (_n, price) => {
    planPriceFind.mockResolvedValue(price);
    await expect(run()).rejects.toMatchObject({ code: "plan_price_not_found" });
  });

  it("hợp lệ → đơn planPriceId, không bundle/course, VND, mô tả không dấu", async () => {
    const r = await run();
    expect(r.orderId).toBe("o1");
    const data = orderCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({ userId: "u1", planPriceId: "pp1", courseId: null, bundleId: null, amountCents: 99000, currency: "VND", provider: "sepay_pg" });
    expect(r.fields[0]![1]).toBe("Thanh toan goi Goi Dac Biet thang");
  });
});
