import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@feedbackme/db";

const { sendTemplatedEmail } = vi.hoisted(() => ({ sendTemplatedEmail: vi.fn() }));
vi.mock("../../email/templates", async (orig) => ({ ...(await orig<typeof import("../../email/templates")>()), sendTemplatedEmail }));

import { settleGatewayPayment } from "../orderPayment";
import { redeemAnyCode } from "../bundleCode";
import { accessText, formatOrderAmount } from "../purchaseEmail";
import { createCourse, publishCourse } from "../../courses/courses";
import { registerUser } from "../../auth/register";
import { generateAccessCodes } from "../accessCode";

const BASE = "http://localhost:3000";
const SITE = "https://limio.vn";
async function makeUser(email: string) {
  return (await registerUser({ email, password: "password1234", displayName: "Học viên " + email }, BASE)).userId;
}
beforeEach(() => sendTemplatedEmail.mockReset().mockResolvedValue({ delivered: true, loggedOnly: false, source: "fallback" }));

async function pendingOrder(tag: string) {
  const owner = await makeUser(`pe-owner-${tag}@e.com`);
  const learner = await makeUser(`pe-learner-${tag}@e.com`);
  const { courseId } = await createCourse(owner, { title: "Khoá thử email", description: "d", slug: `pe-${tag}`, personalizationEnabled: false });
  await publishCourse(owner, courseId);
  const plan = await prisma.courseAccessPlan.create({
    data: { courseId, label: "1 năm", durationMonths: 12, priceCents: 199_000, currency: "VND", createdBy: owner },
  });
  const order = await prisma.order.create({
    data: { userId: learner, courseId, accessPlanId: plan.id, amountCents: 199_000, currency: "VND", provider: "sepay_pg", status: "pending", providerRef: `LMPE${tag}` },
  });
  return { owner, learner, courseId, order };
}

describe("email xác nhận đơn hàng", () => {
  it("đơn thanh toán thành công + có baseUrl → gửi đúng một email biên nhận, IPN gửi lại không gửi thêm", async () => {
    const { order } = await pendingOrder("a1");
    sendTemplatedEmail.mockClear(); // bỏ email xác thực tài khoản lúc dựng dữ liệu
    const ipn = { provider: "sepay_pg" as const, txnRef: "LMPEa1", paidAmountCents: 199_000, success: true, gatewayTxnRef: "T1" };
    expect((await settleGatewayPayment(ipn, prisma, { baseUrl: SITE })).result).toBe("paid");
    expect(sendTemplatedEmail).toHaveBeenCalledTimes(1);
    const call = sendTemplatedEmail.mock.calls[0]![0];
    expect(call.key).toBe("order.confirmation");
    expect(call.to).toBe("pe-learner-a1@e.com");
    expect(call.variables).toMatchObject({ orderCode: "LMPEa1", itemTitle: "Khoá thử email", methodLabel: "SePay (QR, thẻ)", actionUrl: `${SITE}/learn/pe-a1` });
    expect(call.variables.amountText).toContain("199.000");
    expect(call.variables.accessText).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(order.id).toBeTruthy();

    expect((await settleGatewayPayment(ipn, prisma, { baseUrl: SITE })).result).toBe("already_confirmed");
    expect(sendTemplatedEmail).toHaveBeenCalledTimes(1);
  });

  it("không có baseUrl thì không gửi; thanh toán sai số tiền hay thất bại thì không gửi", async () => {
    await pendingOrder("a2");
    sendTemplatedEmail.mockClear();
    const ipn = { provider: "sepay_pg" as const, txnRef: "LMPEa2", paidAmountCents: 1, success: true };
    await settleGatewayPayment(ipn, prisma, { baseUrl: SITE });
    await settleGatewayPayment({ ...ipn, paidAmountCents: 199_000, success: false }, prisma, { baseUrl: SITE });
    expect(sendTemplatedEmail).not.toHaveBeenCalled();
    await settleGatewayPayment({ ...ipn, paidAmountCents: 199_000, success: true }); // không baseUrl
    expect(sendTemplatedEmail).not.toHaveBeenCalled();
  });

  it("gửi email lỗi không làm hỏng việc cấp quyền", async () => {
    const { learner, courseId } = await pendingOrder("a3");
    // Chỉ email xác nhận đơn lỗi; email khác (vd cấp thưởng) vẫn gửi được.
    sendTemplatedEmail.mockReset().mockImplementation(async (a?: { key: string }) => {
      if (a?.key === "order.confirmation") throw new Error("smtp down");
      return { delivered: true, loggedOnly: false, source: "fallback" };
    });
    const r = await settleGatewayPayment({ provider: "sepay_pg", txnRef: "LMPEa3", paidAmountCents: 199_000, success: true }, prisma, { baseUrl: SITE });
    expect(r.result).toBe("paid");
    expect(await prisma.enrollment.findUnique({ where: { userId_courseId: { userId: learner, courseId } } })).not.toBeNull();
  });
});

describe("email đơn trọn bộ", () => {
  /** Trang `/me` không có nội dung riêng: liên kết phải tới thẳng "Khoá học của tôi". */
  it("đơn trọn bộ đã trả → liên kết tới Khoá học của tôi, ghi đủ số khoá", async () => {
    const { owner, learner, courseId } = await pendingOrder("b1");
    const bundle = await prisma.courseBundle.create({
      data: { slug: "pe-bundle-b1", title: "Trọn bộ thử", description: "d", priceCents: 799_000, currency: "VND", createdBy: owner, items: { create: [{ courseId }] } },
    });
    await prisma.order.create({
      data: { userId: learner, bundleId: bundle.id, amountCents: 799_000, currency: "VND", provider: "sepay_pg", status: "pending", providerRef: "LMPEb1combo" },
    });
    sendTemplatedEmail.mockClear();
    const r = await settleGatewayPayment({ provider: "sepay_pg", txnRef: "LMPEb1combo", paidAmountCents: 799_000, success: true }, prisma, { baseUrl: SITE });
    expect(r.result).toBe("paid");
    const call = sendTemplatedEmail.mock.calls.map((c) => c[0]).find((c) => c.key === "order.confirmation")!;
    expect(call.variables).toMatchObject({ itemTitle: "Trọn bộ thử (1 khoá)", actionUrl: `${SITE}/me/enrollments` });
  });

  it("kích hoạt trọn bộ bằng mã → liên kết tới Khoá học của tôi", async () => {
    const learner = await makeUser("pe-learner-b2@e.com");
    sendTemplatedEmail.mockClear();
    const { sendCodeActivatedEmail } = await import("../purchaseEmail");
    await sendCodeActivatedEmail(learner, { itemTitle: "Trọn bộ thử", courseSlug: null, accessExpiresAt: null }, SITE);
    expect(sendTemplatedEmail.mock.calls[0]![0].variables.actionUrl).toBe(`${SITE}/me/enrollments`);
  });
});

describe("email kích hoạt bằng mã", () => {
  it("đổi mã khoá thành công → một email 'đã kích hoạt' (không có mã, không có số tiền), không kèm email chào mừng", async () => {
    const owner = await makeUser("pe-owner-c1@e.com");
    const learner = await makeUser("pe-learner-c1@e.com");
    const { courseId } = await createCourse(owner, { title: "Khoá mã", description: "d", slug: "pe-code-1", personalizationEnabled: false });
    await publishCourse(owner, courseId);
    const [code] = await generateAccessCodes(courseId, owner, 1);
    sendTemplatedEmail.mockClear();
    await redeemAnyCode(learner, code!.code, prisma, { baseUrl: SITE });
    expect(sendTemplatedEmail).toHaveBeenCalledTimes(1);
    const call = sendTemplatedEmail.mock.calls[0]![0];
    expect(call.key).toBe("course.activated");
    expect(call.variables.actionUrl).toBe(`${SITE}/learn/pe-code-1`);
    expect(JSON.stringify(call.variables)).not.toContain(code!.code);
  });
});

describe("email xác nhận mua gói", () => {
  it("đơn gói dùng mẫu plan.purchase_confirmation với ngày của dòng mua", async () => {
    const user = await makeUser("pe-plan-1@e.com");
    const plan = await prisma.plan.create({ data: { key: "pe-pro", name: "Pro", scope: "individual", isPublic: true } });
    const price = await prisma.planPrice.create({ data: { planId: plan.id, period: "year", amountVnd: 990_000 } });
    const order = await prisma.order.create({
      data: { userId: user, planPriceId: price.id, amountCents: 990_000, currency: "VND", provider: "sepay_pg", status: "pending", providerRef: "LMPEPLAN1" },
    });
    await prisma.subscription.create({
      data: { planId: plan.id, userId: user, source: "purchase", startsAt: new Date("2026-11-29T03:00:00Z"), endsAt: new Date("2027-11-29T03:00:00Z"), orderId: order.id },
    });
    sendTemplatedEmail.mockClear();
    await prisma.order.update({ where: { id: order.id }, data: { status: "paid", paidAt: new Date() } });
    const { sendOrderConfirmationEmail } = await import("../purchaseEmail");
    await sendOrderConfirmationEmail(order.id, SITE);
    expect(sendTemplatedEmail).toHaveBeenCalledTimes(1);
    const call = sendTemplatedEmail.mock.calls[0]![0];
    expect(call.key).toBe("plan.purchase_confirmation");
    expect(call.to).toBe("pe-plan-1@e.com");
    expect(call.variables).toMatchObject({
      planName: "Pro",
      periodLabel: "1 năm",
      actionUrl: `${SITE}/me/goi`,
      startsAt: "10:00 29/11/2026",
      endsAt: "hết ngày 29/11/2027",
      extendedUntil: "",
    });
    expect(call.variables.amount).toContain("990.000");
  });

  it("đơn gia hạn (dòng của đơn khác) ⇒ chỉ nói gia hạn đến ngày dùng cuối", async () => {
    const user = await makeUser("pe-plan-2@e.com");
    const plan = await prisma.plan.create({ data: { key: "pe-pro-2", name: "Pro", scope: "individual", isPublic: true } });
    const price = await prisma.planPrice.create({ data: { planId: plan.id, period: "month", amountVnd: 99_000 } });
    const first = await prisma.order.create({
      data: { userId: user, planPriceId: price.id, amountCents: 99_000, currency: "VND", provider: "sepay_pg", status: "paid", providerRef: "LMPEPLAN2A" },
    });
    const second = await prisma.order.create({
      data: { userId: user, planPriceId: price.id, amountCents: 99_000, currency: "VND", provider: "sepay_pg", status: "paid", paidAt: new Date(), providerRef: "LMPEPLAN2B" },
    });
    // 01/03/2027 00:00 giờ VN = 28/02/2027 17:00Z ⇒ ngày dùng cuối 28/02/2027.
    await prisma.subscription.create({
      data: { planId: plan.id, userId: user, source: "purchase", startsAt: new Date("2026-12-31T17:00:00Z"), endsAt: new Date("2027-02-28T17:00:00Z"), orderId: first.id },
    });
    sendTemplatedEmail.mockClear();
    const { sendOrderConfirmationEmail } = await import("../purchaseEmail");
    await sendOrderConfirmationEmail(second.id, SITE);
    const call = sendTemplatedEmail.mock.calls[0]![0];
    expect(call.variables).toMatchObject({ extendedUntil: "hết ngày 28/02/2027", startsAt: "" });
    const { renderTemplate } = await vi.importActual<typeof import("../../email/templates")>("../../email/templates");
    const r = await renderTemplate({ key: "plan.purchase_confirmation", variables: call.variables });
    expect(r.text).toContain("Gia hạn đến: hết ngày 28/02/2027");
    expect(r.text).not.toContain("Bắt đầu");
  });
});

describe("định dạng", () => {
  it("số tiền VND và hạn truy cập", () => {
    expect(formatOrderAmount(199_000, "VND")).toContain("199.000");
    expect(accessText([null])).toBe("Không giới hạn thời gian");
    expect(accessText([new Date("2027-11-25T10:00:00Z"), null])).toBe("25/11/2027");
    expect(accessText([])).toBe("Đã mở");
  });
});
