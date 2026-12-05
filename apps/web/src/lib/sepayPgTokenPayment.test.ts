import { beforeEach, describe, expect, it, vi } from "vitest";

const { createTokenOrder, getSepayPgConfig, buildSepayPgCheckout } = vi.hoisted(() => ({
  createTokenOrder: vi.fn(),
  getSepayPgConfig: vi.fn(),
  buildSepayPgCheckout: vi.fn(),
}));

vi.mock("@feedbackme/core-feedback", () => ({ createTokenOrder }));
vi.mock("@/lib/sepayPg", () => ({ getSepayPgConfig, buildSepayPgCheckout }));
vi.mock("@/lib/sepayPgPayment", () => ({
  SepayPgPaymentError: class extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  },
}));

import { createSepayPgTokenPayment } from "./sepayPgTokenPayment";

const OID = "11111111-2222-4333-8444-555555555555";
const run = () => createSepayPgTokenPayment({ userId: "u1", packageId: "pk1", origin: "https://limio.vn" });

describe("createSepayPgTokenPayment", () => {
  beforeEach(() => {
    getSepayPgConfig.mockReset().mockResolvedValue({ cfg: true });
    createTokenOrder.mockReset().mockResolvedValue({ id: OID, code: "LMABCDEF", priceVnd: 30000, tokens: 300000 });
    buildSepayPgCheckout.mockReset().mockReturnValue({ url: "https://pay", fields: [["signature", "s"]] });
  });

  it("cổng chưa cấu hình → sepay_pg_not_configured, không tạo đơn", async () => {
    getSepayPgConfig.mockResolvedValue(null);
    await expect(run()).rejects.toMatchObject({ code: "sepay_pg_not_configured" });
    expect(createTokenOrder).not.toHaveBeenCalled();
  });

  it("tạo đơn sepay_pg, ký form với mã đơn, giá, mô tả không dấu và địa chỉ quay về tokenOrder", async () => {
    const r = await run();
    expect(r).toEqual({ orderId: OID, url: "https://pay", fields: [["signature", "s"]] });
    expect(createTokenOrder).toHaveBeenCalledWith("u1", "pk1", undefined, { provider: "sepay_pg" });
    const ret = (s: string) => `https://limio.vn/api/payments/sepaypg/return?tokenOrder=${OID}&status=${s}`;
    expect(buildSepayPgCheckout).toHaveBeenCalledWith(
      { cfg: true },
      {
        invoiceNumber: "LMABCDEF",
        amount: 30000,
        description: "Thanh toan token AI 300000",
        successUrl: ret("success"),
        errorUrl: ret("error"),
        cancelUrl: ret("cancel"),
      },
    );
  });

  it("lỗi gói ném nguyên cho route", async () => {
    createTokenOrder.mockRejectedValue(Object.assign(new Error("package_inactive"), { code: "package_inactive" }));
    await expect(run()).rejects.toMatchObject({ code: "package_inactive" });
  });
});
