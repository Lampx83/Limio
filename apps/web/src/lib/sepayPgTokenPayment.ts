import { createTokenOrder } from "@feedbackme/core-feedback";
import { buildSepayPgCheckout, getSepayPgConfig, type SepayPgField } from "@/lib/sepayPg";
import { SepayPgPaymentError } from "@/lib/sepayPgPayment";

/**
 * Mua token AI qua cổng SePay (docs/tieu-chi/mua-token-ai-sepay.md, AC1): tạo `AiTokenOrder` `pending` với
 * `provider = sepay_pg` (chốt token + giá) và form khởi tạo thanh toán đã ký. Mã hoá đơn gửi cổng là `code` của đơn
 * (LM + 6 ký tự; đơn `Order` dùng LM + 10 nên không trùng). Token chỉ được cộng ở IPN, không bao giờ ở đây hay ở trang
 * quay về. Lỗi gói (`TokenOrderError`) ném nguyên cho route ánh xạ.
 */
export async function createSepayPgTokenPayment(input: {
  userId: string;
  packageId: string;
  /** Gốc địa chỉ site (SITE_URL) để dựng địa chỉ quay về. */
  origin: string;
}): Promise<{ orderId: string; url: string; fields: SepayPgField[] }> {
  // Kiểm cổng TRƯỚC khi tạo đơn: cổng chưa cấu hình thì không để lại đơn mồ côi.
  const cfg = await getSepayPgConfig();
  if (!cfg) throw new SepayPgPaymentError("sepay_pg_not_configured");

  const order = await createTokenOrder(input.userId, input.packageId, undefined, { provider: "sepay_pg" });
  const ret = (status: string) =>
    `${input.origin}/api/payments/sepaypg/return?tokenOrder=${order.id}&status=${status}`;
  const checkout = buildSepayPgCheckout(cfg, {
    invoiceNumber: order.code,
    amount: order.priceVnd,
    description: `Thanh toan token AI ${order.tokens}`,
    successUrl: ret("success"),
    errorUrl: ret("error"),
    cancelUrl: ret("cancel"),
  });
  return { orderId: order.id, ...checkout };
}
