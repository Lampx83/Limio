import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  class TokenOrderError extends Error {
    constructor(public readonly code: string, public readonly details?: unknown) {
      super(code);
    }
  }
  class SepayPgPaymentError extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  }
  return {
    TokenOrderError,
    SepayPgPaymentError,
    requireUserId: vi.fn(),
    createTokenOrder: vi.fn(),
    listUserOrders: vi.fn(),
    getSiteSetting: vi.fn(),
    getAiTokensPageLocked: vi.fn(),
    getSepayPgConfig: vi.fn(),
    createSepayPgTokenPayment: vi.fn(),
  };
});

vi.mock("@/lib/session", () => ({ requireUserId: h.requireUserId }));
vi.mock("@/lib/apiHelpers", () => ({ readJson: async (r: Request) => r.json() }));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://limio.vn" }));
vi.mock("@/lib/site-settings", () => ({ getSiteSetting: h.getSiteSetting, getAiTokensPageLocked: h.getAiTokensPageLocked }));
vi.mock("@/lib/sepayPg", () => ({ getSepayPgConfig: h.getSepayPgConfig }));
vi.mock("@/lib/sepayPgPayment", () => ({ SepayPgPaymentError: h.SepayPgPaymentError }));
vi.mock("@/lib/sepayPgTokenPayment", () => ({ createSepayPgTokenPayment: h.createSepayPgTokenPayment }));
vi.mock("@feedbackme/core-feedback", () => ({
  TokenOrderError: h.TokenOrderError,
  createTokenOrder: h.createTokenOrder,
  listUserOrders: h.listUserOrders,
}));

const post = (body: unknown) =>
  new Request("http://x/api/ai/token-orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  h.requireUserId.mockReset().mockResolvedValue("u1");
  h.createTokenOrder.mockReset();
  h.listUserOrders.mockReset().mockResolvedValue([]);
  h.getSiteSetting.mockReset().mockResolvedValue(null);
  h.getAiTokensPageLocked.mockReset().mockResolvedValue(false);
  h.getSepayPgConfig.mockReset().mockResolvedValue({ merchantId: "m" });
  h.createSepayPgTokenPayment.mockReset();
});

describe("GET /api/ai/token-orders", () => {
  it("báo cổng đã cấu hình hay chưa", async () => {
    const { GET } = await import("./route");
    expect((await (await GET()).json()).gateway).toBe(true);
    h.getSepayPgConfig.mockResolvedValue(null);
    expect((await (await GET()).json()).gateway).toBe(false);
  });
});

describe("POST /api/ai/token-orders — provider sepay_pg", () => {
  it("hợp lệ → 200 { checkout }, địa chỉ từ SITE_URL", async () => {
    const checkout = { orderId: "o1", url: "https://pay", fields: [["a", "b"]] };
    h.createSepayPgTokenPayment.mockResolvedValue(checkout);
    const { POST } = await import("./route");
    const res = await POST(post({ packageId: "pk1", provider: "sepay_pg" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ checkout });
    expect(h.createSepayPgTokenPayment).toHaveBeenCalledWith({ userId: "u1", packageId: "pk1", origin: "https://limio.vn" });
    expect(h.createTokenOrder).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập → 401", async () => {
    h.requireUserId.mockResolvedValue(null);
    const { POST } = await import("./route");
    expect((await POST(post({ packageId: "pk1", provider: "sepay_pg" }))).status).toBe(401);
  });

  it("trang token đang khoá → 404 cho cả cổng lẫn chuyển khoản, không tạo đơn", async () => {
    h.getAiTokensPageLocked.mockResolvedValue(true);
    const { POST, GET } = await import("./route");
    expect((await POST(post({ packageId: "pk1", provider: "sepay_pg" }))).status).toBe(404);
    expect((await POST(post({ packageId: "pk1" }))).status).toBe(404);
    expect((await GET()).status).toBe(404);
    expect(h.createSepayPgTokenPayment).not.toHaveBeenCalled();
    expect(h.createTokenOrder).not.toHaveBeenCalled();
  });

  it("cổng chưa cấu hình → 503", async () => {
    h.createSepayPgTokenPayment.mockRejectedValue(new h.SepayPgPaymentError("sepay_pg_not_configured"));
    const { POST } = await import("./route");
    const res = await POST(post({ packageId: "pk1", provider: "sepay_pg" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "sepay_pg_not_configured" });
  });

  it.each([["package_not_found"], ["package_inactive"]])("%s → 400", async (code) => {
    h.createSepayPgTokenPayment.mockRejectedValue(new h.TokenOrderError(code));
    const { POST } = await import("./route");
    const res = await POST(post({ packageId: "pk1", provider: "sepay_pg" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(code);
  });

  it("thiếu packageId → 400", async () => {
    const { POST } = await import("./route");
    expect((await POST(post({ provider: "sepay_pg" }))).status).toBe(400);
  });
});

describe("POST /api/ai/token-orders — chuyển khoản (giữ nguyên)", () => {
  it("không có provider → tạo đơn chuyển khoản", async () => {
    h.createTokenOrder.mockResolvedValue({ id: "o2", code: "LMAAAAAA" });
    const { POST } = await import("./route");
    const res = await POST(post({ packageId: "pk1" }));
    expect(res.status).toBe(200);
    expect((await res.json()).order.id).toBe("o2");
    expect(h.createTokenOrder).toHaveBeenCalledWith("u1", "pk1");
    expect(h.createSepayPgTokenPayment).not.toHaveBeenCalled();
  });

  it("quá nhiều đơn chờ → 429", async () => {
    h.createTokenOrder.mockRejectedValue(new h.TokenOrderError("too_many_pending", { pending: 3 }));
    const { POST } = await import("./route");
    expect((await POST(post({ packageId: "pk1" }))).status).toBe(429);
  });
});
