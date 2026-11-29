import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { RoleName } from "@feedbackme/shared-types";
import {
  MAX_PENDING_ORDERS,
  cancelTokenOrder,
  confirmTokenOrder,
  createTokenOrder,
  findTokenGatewayOrder,
  settleTokenGatewayPayment,
} from "../aiTutor/tokenOrders";
import { getTokenBudget } from "../aiTutor/tokenWallet";

// docs/tieu-chi/mua-token-ai-sepay.md — đơn token qua cổng SePay, IPN tự cộng token.

async function makeUser(slug: string) {
  const user = await prisma.user.create({
    data: { email: `gw-${slug}@e.com`, passwordHash: "x", displayName: slug },
  });
  const r = await prisma.role.findUniqueOrThrow({ where: { name: RoleName.Learner } });
  await prisma.userRole.create({ data: { userId: user.id, roleId: r.id } });
  return user;
}

async function makePackage(slug: string, tokens = 300_000, priceVnd = 30_000) {
  return prisma.aiTokenPackage.create({ data: { name: `Gói ${slug}`, tokens, priceVnd } });
}

async function purchaseRows(userId: string) {
  return prisma.aiTokenLedger.count({ where: { userId, kind: "purchase" } });
}

describe("tạo đơn qua cổng", () => {
  it("ghi provider sepay_pg, mặc định vẫn là chuyển khoản", async () => {
    const user = await makeUser("prov");
    const pkg = await makePackage("prov");
    const gw = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    const bank = await createTokenOrder(user.id, pkg.id);
    expect(gw.provider).toBe("sepay_pg");
    expect(gw.status).toBe("pending");
    expect(gw.code).toMatch(/^LM[2-9A-HJ-NP-Z]{6}$/);
    expect(bank.provider).toBe("bank_transfer");
  });

  it("đơn cổng bỏ dở không tính vào giới hạn đơn chờ", async () => {
    const user = await makeUser("limit");
    const pkg = await makePackage("limit");
    for (let i = 0; i < MAX_PENDING_ORDERS + 2; i++) {
      await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    }
    // Vẫn đặt được đủ 3 đơn chuyển khoản.
    for (let i = 0; i < MAX_PENDING_ORDERS; i++) {
      await createTokenOrder(user.id, pkg.id);
    }
    await expect(createTokenOrder(user.id, pkg.id)).rejects.toMatchObject({ code: "too_many_pending" });
    // Đơn cổng vẫn tạo được dù đã đủ 3 đơn chuyển khoản chờ.
    await expect(
      createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" }),
    ).resolves.toMatchObject({ provider: "sepay_pg" });
  });
});

describe("settleTokenGatewayPayment (IPN)", () => {
  it("đúng số tiền ⇒ lật paid, ghi mã giao dịch, cộng token một lần", async () => {
    const user = await makeUser("paid");
    const pkg = await makePackage("paid");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    const before = await getTokenBudget(user.id);

    const r = await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000, gatewayTxnRef: "TX-1" });
    expect(r).toEqual({ result: "paid", orderId: order.id });

    const row = await prisma.aiTokenOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(row.status).toBe("paid");
    expect(row.gatewayTxnRef).toBe("TX-1");
    expect(row.confirmedAt).not.toBeNull();
    const after = await getTokenBudget(user.id);
    expect(after.purchased).toBe(before.purchased + 300_000);
    expect(after.monthlyRemaining).toBe(before.monthlyRemaining);
    expect(await purchaseRows(user.id)).toBe(1);
  });

  it("IPN gửi lại ⇒ already_confirmed, không cộng đôi", async () => {
    const user = await makeUser("replay");
    const pkg = await makePackage("replay");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });

    await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000 });
    const again = await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000, gatewayTxnRef: "TX-2" });
    expect(again).toEqual({ result: "already_confirmed", orderId: order.id });
    expect(await purchaseRows(user.id)).toBe(1);
    expect((await getTokenBudget(user.id)).purchased).toBe(300_000);
  });

  it("hai IPN song song chỉ cộng một lần", async () => {
    const user = await makeUser("race");
    const pkg = await makePackage("race");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    await getTokenBudget(user.id);

    const results = await Promise.all([
      settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000 }),
      settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000 }),
    ]);
    expect(results.map((r) => r.result).sort()).toEqual(["already_confirmed", "paid"]);
    expect(await purchaseRows(user.id)).toBe(1);
    expect((await getTokenBudget(user.id)).purchased).toBe(300_000);
  });

  it("số tiền lệch ⇒ amount_mismatch, không đổi gì", async () => {
    const user = await makeUser("mismatch");
    const pkg = await makePackage("mismatch");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });

    const r = await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 29_999 });
    expect(r.result).toBe("amount_mismatch");
    const row = await prisma.aiTokenOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(row.status).toBe("pending");
    expect(row.gatewayTxnRef).toBeNull();
    expect(await purchaseRows(user.id)).toBe(0);
  });

  it("đơn lạ hoặc đơn chuyển khoản ⇒ order_not_found", async () => {
    const user = await makeUser("unknown");
    const pkg = await makePackage("unknown");
    const bank = await createTokenOrder(user.id, pkg.id);

    expect((await settleTokenGatewayPayment({ code: "LMZZZZZZ", paidAmountVnd: 30_000 })).result).toBe("order_not_found");
    // Đơn chuyển khoản không bao giờ được cộng qua IPN cổng.
    expect((await settleTokenGatewayPayment({ code: bank.code, paidAmountVnd: 30_000 })).result).toBe("order_not_found");
    expect(await purchaseRows(user.id)).toBe(0);
  });

  it("đơn đã huỷ mà tiền vẫn về ⇒ vẫn cộng", async () => {
    const user = await makeUser("cancelled");
    const admin = await makeUser("admin-x");
    const pkg = await makePackage("cancelled");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    await cancelTokenOrder(order.id, admin.id, "bỏ dở");

    const r = await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000, gatewayTxnRef: "TX-C" });
    expect(r.result).toBe("paid");
    expect((await prisma.aiTokenOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("paid");
    expect((await getTokenBudget(user.id)).purchased).toBe(300_000);
  });

  it("admin xác nhận tay trước, IPN đến sau ⇒ cộng một lần", async () => {
    const user = await makeUser("manual");
    const admin = await makeUser("admin-m");
    const pkg = await makePackage("manual");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });

    expect((await confirmTokenOrder(order.id, admin.id)).credited).toBe(true);
    const r = await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000 });
    expect(r.result).toBe("already_confirmed");
    expect(await purchaseRows(user.id)).toBe(1);
  });

  it("IPN trước, admin bấm xác nhận sau ⇒ không cộng lại", async () => {
    const user = await makeUser("after");
    const admin = await makeUser("admin-a");
    const pkg = await makePackage("after");
    const order = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });

    await settleTokenGatewayPayment({ code: order.code, paidAmountVnd: 30_000 });
    expect((await confirmTokenOrder(order.id, admin.id)).credited).toBe(false);
    expect(await purchaseRows(user.id)).toBe(1);
  });
});

describe("findTokenGatewayOrder", () => {
  it("chỉ tìm đơn sepay_pg theo mã", async () => {
    const user = await makeUser("find");
    const pkg = await makePackage("find");
    const gw = await createTokenOrder(user.id, pkg.id, undefined, { provider: "sepay_pg" });
    const bank = await createTokenOrder(user.id, pkg.id);

    expect(await findTokenGatewayOrder(gw.code)).toEqual({ id: gw.id, priceVnd: 30_000, status: "pending" });
    expect(await findTokenGatewayOrder(bank.code)).toBeNull();
    expect(await findTokenGatewayOrder("LMZZZZZZ")).toBeNull();
  });
});
