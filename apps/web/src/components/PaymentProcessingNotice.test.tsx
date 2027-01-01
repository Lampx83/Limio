import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PaymentDelayedMessage } from "./PaymentProcessingNotice";

describe("thông báo thanh toán chậm", () => {
  it("dùng cho mọi cổng: không nhắc Stripe, không đòi email xác nhận chưa gửi", () => {
    const h = renderToStaticMarkup(<PaymentDelayedMessage />);
    expect(h).toContain("Thanh toán đang được xử lý");
    expect(h).not.toMatch(/stripe/i);
    expect(h).not.toContain("email xác nhận");
  });
});
