import { beforeEach, describe, expect, it, vi } from "vitest";

// IPN cổng SePay: mã hoá đơn không có ở Order thì rơi về đơn token AI (docs/tieu-chi/mua-token-ai-sepay.md, AC2).

const h = vi.hoisted(() => ({
  getSepayPgConfig: vi.fn(),
  fetchSepayPgOrder: vi.fn(),
  verifySepayPgIpnSecret: vi.fn(),
  settleGatewayPayment: vi.fn(),
  settleTokenGatewayPayment: vi.fn(),
  findTokenGatewayOrder: vi.fn(),
  orderFindFirst: vi.fn(),
  allow: vi.fn(),
}));

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://limio.vn" }));
vi.mock("@feedbackme/db", () => ({ prisma: { order: { findFirst: h.orderFindFirst } } }));
vi.mock("@feedbackme/core-lms", () => ({ settleGatewayPayment: h.settleGatewayPayment }));
vi.mock("@feedbackme/core-feedback", () => ({
  settleTokenGatewayPayment: h.settleTokenGatewayPayment,
  findTokenGatewayOrder: h.findTokenGatewayOrder,
}));
vi.mock("@/lib/rate-limit", () => ({ allow: h.allow, clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/sepayPg", async () => {
  const real = await vi.importActual<typeof import("@/lib/sepayPg")>("@/lib/sepayPg");
  return {
    parseSepayPgIpn: real.parseSepayPgIpn,
    getSepayPgConfig: h.getSepayPgConfig,
    fetchSepayPgOrder: h.fetchSepayPgOrder,
    verifySepayPgIpnSecret: h.verifySepayPgIpnSecret,
  };
});

const ipnBody = (invoice: string, amount = "30000.00") => ({
  notification_type: "ORDER_PAID",
  order: { order_status: "CAPTURED", order_invoice_number: invoice, order_amount: amount, order_id: "SEPAY-O1" },
  transaction: { transaction_status: "APPROVED", transaction_id: "TX-9" },
});
const post = (body: unknown, secret?: string) =>
  new Request("http://x/api/webhooks/sepaypg", {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { "x-secret-key": secret } : {}) },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  for (const f of Object.values(h)) f.mockReset();
  h.getSepayPgConfig.mockResolvedValue({ merchantId: "m", secretKey: "s", ipnSecret: "ipn", env: "sandbox" });
  h.allow.mockResolvedValue({ ok: true });
  h.verifySepayPgIpnSecret.mockImplementation((hdr: string | null, s: string) => hdr === s);
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("IPN tin bằng khoá — đơn token", () => {
  it("Order không có mã ⇒ cộng đơn token với số tiền trong thân IPN", async () => {
    h.settleGatewayPayment.mockResolvedValue({ result: "order_not_found" });
    h.settleTokenGatewayPayment.mockResolvedValue({ result: "paid", orderId: "t1" });
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMABCDEF"), "ipn"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, result: "paid" });
    expect(h.settleTokenGatewayPayment).toHaveBeenCalledWith({ code: "LMABCDEF", paidAmountVnd: 30000, gatewayTxnRef: "TX-9" });
  });

  it("đơn Order có thật ⇒ không đụng đơn token", async () => {
    h.settleGatewayPayment.mockResolvedValue({ result: "granted" });
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMABCDEFGHIJ"), "ipn"));
    expect(await res.json()).toEqual({ success: true, result: "granted" });
    expect(h.settleTokenGatewayPayment).not.toHaveBeenCalled();
  });

  it("lỗi tạm thời khi cộng token ⇒ 500 để SePay gửi lại", async () => {
    h.settleGatewayPayment.mockResolvedValue({ result: "order_not_found" });
    h.settleTokenGatewayPayment.mockRejectedValue(new Error("db down"));
    const { POST } = await import("./route");
    expect((await POST(post(ipnBody("LMABCDEF"), "ipn"))).status).toBe(500);
  });
});

describe("IPN không tin được thân — đơn token", () => {
  it("đơn token có thật ⇒ hỏi API, cộng theo số tiền API xác nhận", async () => {
    h.orderFindFirst.mockResolvedValue(null);
    h.findTokenGatewayOrder.mockResolvedValue({ id: "t1", priceVnd: 30000, status: "pending" });
    h.fetchSepayPgOrder.mockResolvedValue({ status: "CAPTURED", amount: 30000, invoiceNumber: "LMABCDEF" });
    h.settleTokenGatewayPayment.mockResolvedValue({ result: "paid", orderId: "t1" });
    const { POST } = await import("./route");
    // Thân IPN khai số tiền khác: không được tin.
    const res = await POST(post(ipnBody("LMABCDEF", "1.00")));
    expect(await res.json()).toEqual({ success: true, result: "paid" });
    expect(h.settleTokenGatewayPayment).toHaveBeenCalledWith({ code: "LMABCDEF", paidAmountVnd: 30000, gatewayTxnRef: "TX-9" });
    expect(h.settleGatewayPayment).not.toHaveBeenCalled();
  });

  it("đơn token đã paid ⇒ already_confirmed, không gọi API", async () => {
    h.orderFindFirst.mockResolvedValue(null);
    h.findTokenGatewayOrder.mockResolvedValue({ id: "t1", priceVnd: 30000, status: "paid" });
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMABCDEF")));
    expect(await res.json()).toEqual({ success: true, result: "already_confirmed" });
    expect(h.fetchSepayPgOrder).not.toHaveBeenCalled();
    expect(h.settleTokenGatewayPayment).not.toHaveBeenCalled();
  });

  it("API chưa xác nhận CAPTURED ⇒ không cộng", async () => {
    h.orderFindFirst.mockResolvedValue(null);
    h.findTokenGatewayOrder.mockResolvedValue({ id: "t1", priceVnd: 30000, status: "pending" });
    h.fetchSepayPgOrder.mockResolvedValue({ status: "PENDING", amount: 30000, invoiceNumber: "LMABCDEF" });
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMABCDEF")));
    expect(await res.json()).toEqual({ success: true, result: "not_confirmed" });
    expect(h.settleTokenGatewayPayment).not.toHaveBeenCalled();
  });

  it("mã lạ ở cả hai bảng ⇒ order_not_found, không gọi API", async () => {
    h.orderFindFirst.mockResolvedValue(null);
    h.findTokenGatewayOrder.mockResolvedValue(null);
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMZZZZZZ")));
    expect(await res.json()).toEqual({ success: true, result: "order_not_found" });
    expect(h.fetchSepayPgOrder).not.toHaveBeenCalled();
  });

  it("đơn Order có thật ⇒ đi đường cũ, không tra đơn token", async () => {
    h.orderFindFirst.mockResolvedValue({ amountCents: 50000, status: "pending" });
    h.fetchSepayPgOrder.mockResolvedValue({ status: "CAPTURED", amount: 50000, invoiceNumber: "LMABCDEFGHIJ" });
    h.settleGatewayPayment.mockResolvedValue({ result: "granted" });
    const { POST } = await import("./route");
    const res = await POST(post(ipnBody("LMABCDEFGHIJ", "50000")));
    expect(await res.json()).toEqual({ success: true, result: "granted" });
    expect(h.findTokenGatewayOrder).not.toHaveBeenCalled();
    expect(h.settleTokenGatewayPayment).not.toHaveBeenCalled();
  });
});
