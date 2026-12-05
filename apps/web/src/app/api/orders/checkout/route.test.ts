import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUserId, createSepayPgPayment, SepayPgPaymentError } = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  createSepayPgPayment: vi.fn(),
  SepayPgPaymentError: class extends Error {
    constructor(public readonly code: string) { super(code); }
  },
}));

vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://limio.vn" }));
vi.mock("@feedbackme/db", () => ({ prisma: {} }));
vi.mock("@/lib/apiHelpers", () => ({ readJson: async (r: Request) => r.json() }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: () => "unknown" }));
vi.mock("@/lib/payments", () => ({ createCheckoutSession: vi.fn() }));
vi.mock("@/lib/vnpayPayment", () => ({ VnpayPaymentError: class extends Error {}, createVnpayBundlePayment: vi.fn(), createVnpayPayment: vi.fn() }));
vi.mock("@/lib/sepayPayment", () => ({ SepayPaymentError: class extends Error {}, createSepayPayment: vi.fn() }));
vi.mock("@/lib/sepayPgPayment", () => ({ SepayPgPaymentError, createSepayPgPayment }));

const post = (body: unknown) =>
  new Request("http://x/api/orders/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/orders/checkout — gói qua sepay_pg", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue("u1");
    createSepayPgPayment.mockReset();
  });

  it("hợp lệ → 200 { checkout } và truyền planPriceId, không courseId", async () => {
    const checkout = { orderId: "o1", url: "https://pay", fields: [] };
    createSepayPgPayment.mockResolvedValue(checkout);
    const { POST } = await import("./route");
    const res = await POST(post({ planPriceId: "pp1", provider: "sepay_pg" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ checkout });
    expect(createSepayPgPayment).toHaveBeenCalledWith({ userId: "u1", planPriceId: "pp1", courseId: undefined, accessPlanId: undefined, bundleId: undefined, origin: "https://limio.vn" });
  });

  it.each([["plans_disabled"], ["plan_not_purchasable"], ["plan_price_not_found"]])("%s → 400", async (code) => {
    createSepayPgPayment.mockRejectedValue(new SepayPgPaymentError(code));
    const { POST } = await import("./route");
    const res = await POST(post({ planPriceId: "pp1", provider: "sepay_pg" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: code });
  });

  it("chưa cấu hình cổng → 503", async () => {
    createSepayPgPayment.mockRejectedValue(new SepayPgPaymentError("sepay_pg_not_configured"));
    const { POST } = await import("./route");
    expect((await POST(post({ planPriceId: "pp1", provider: "sepay_pg" }))).status).toBe(503);
  });
});
