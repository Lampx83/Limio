import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { settleGatewayPayment } from "../../learning/orderPayment";
import { addVnMonths } from "../coverage";
import { applyPlanPurchase } from "../purchase";
import { TRIAL_ENDS_AT } from "../config";
import { makeOrg, makeTeacher, seedFlagsAndPlans } from "./planFixtures";

const DAY = 24 * 3600_000;
const oldEnv = process.env.PLANS_ENABLED;
let refSeq = 0;

beforeEach(async () => {
  process.env.PLANS_ENABLED = "1";
  await prisma.organization.deleteMany();
  await seedFlagsAndPlans();
  const pro = await prisma.plan.findUniqueOrThrow({ where: { key: "pro" } });
  await prisma.planPrice.createMany({
    data: [
      { planId: pro.id, period: "month", amountVnd: 99_000 },
      { planId: pro.id, period: "year", amountVnd: 990_000 },
    ],
  });
});
afterEach(() => {
  if (oldEnv === undefined) delete process.env.PLANS_ENABLED;
  else process.env.PLANS_ENABLED = oldEnv;
});

async function planOrder(userId: string, planKey: string, period: "month" | "year") {
  const price = await prisma.planPrice.findFirstOrThrow({ where: { plan: { key: planKey }, period } });
  refSeq += 1;
  const ref = `LMPLAN${Date.now()}${refSeq}`;
  const order = await prisma.order.create({
    data: {
      userId,
      planPriceId: price.id,
      amountCents: price.amountVnd,
      currency: "VND",
      provider: "sepay_pg",
      status: "pending",
      providerRef: ref,
    },
  });
  const ipn = (amount = price.amountVnd) =>
    settleGatewayPayment({ provider: "sepay_pg", txnRef: ref, paidAmountCents: amount, success: true, gatewayTxnRef: `T-${ref}` });
  return { order, ipn };
}

const purchasesOf = (userId: string) =>
  prisma.subscription.findMany({ where: { userId, source: "purchase" }, include: { plan: true } });

async function makeSub(planKey: string, where: { userId?: string; organizationId?: string }, source: "trial" | "purchase", startsAt: Date, endsAt: Date) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  return prisma.subscription.create({
    data: { planId: plan.id, userId: where.userId ?? null, organizationId: where.organizationId ?? null, source, startsAt, endsAt },
  });
}

describe("IPN đơn mua gói (settleGatewayPayment + applyPlanPurchase)", () => {
  it("(a) giảng viên Free mua Pro tháng ⇒ một thuê bao purchase +1 tháng, sự kiện started, đơn paid", async () => {
    const teacher = await makeTeacher();
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    const before = Date.now();
    expect(await ipn()).toEqual({ result: "paid", orderId: order.id });

    const subs = await purchasesOf(teacher);
    expect(subs).toHaveLength(1);
    const s = subs[0]!;
    expect(s.plan.key).toBe("pro");
    expect(s.orderId).toBe(order.id);
    expect(s.organizationId).toBeNull();
    expect(s.startsAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(s.startsAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(s.endsAt.getTime()).toBe(addVnMonths(s.startsAt, 1).getTime());
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("paid");

    const ev = await prisma.learningEvent.findMany({
      where: { userId: teacher, eventType: LearningEventType.PlanSubscriptionStarted },
    });
    expect(ev).toHaveLength(1);
    const payload = ev[0]!.payload as Record<string, unknown>;
    expect(payload).toMatchObject({ subscriptionId: s.id, planKey: "pro", scope: "individual", source: "purchase" });
    const json = JSON.stringify(payload);
    expect(json).not.toContain("99000");
    expect(json).not.toContain("@");
    expect(await prisma.auditLog.count({ where: { action: "plan.subscription.purchased", targetUserId: teacher } })).toBe(1);
  });

  it("(b) IPN gửi lại ⇒ không thêm dòng, endsAt không đổi, không thêm sự kiện", async () => {
    const teacher = await makeTeacher();
    const { order, ipn } = await planOrder(teacher, "pro", "year");
    await ipn();
    const first = await purchasesOf(teacher);
    expect(first[0]!.endsAt.getTime()).toBe(addVnMonths(first[0]!.startsAt, 12).getTime());
    expect(await ipn()).toEqual({ result: "already_confirmed", orderId: order.id });
    const again = await purchasesOf(teacher);
    expect(again).toHaveLength(1);
    expect(again[0]!.endsAt.getTime()).toBe(first[0]!.endsAt.getTime());
    expect(
      await prisma.learningEvent.count({
        where: {
          userId: teacher,
          eventType: { in: [LearningEventType.PlanSubscriptionStarted, LearningEventType.PlanSubscriptionExtended] },
        },
      }),
    ).toBe(1);
  });

  it("(c) Pro còn 20 ngày, mua thêm Pro tháng ⇒ cùng dòng, endsAt = cũ + 1 tháng, sự kiện extended", async () => {
    const teacher = await makeTeacher();
    const oldEnds = new Date(Date.now() + 20 * DAY);
    const existing = await makeSub("pro", { userId: teacher }, "purchase", new Date(Date.now() - 10 * DAY), oldEnds);
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    expect(await ipn()).toEqual({ result: "paid", orderId: order.id });

    const subs = await purchasesOf(teacher);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.id).toBe(existing.id);
    expect(subs[0]!.endsAt.getTime()).toBe(addVnMonths(oldEnds, 1).getTime());
    expect(subs[0]!.startsAt.getTime()).toBe(existing.startsAt.getTime());
    const ev = await prisma.learningEvent.findMany({
      where: { userId: teacher, eventType: LearningEventType.PlanSubscriptionExtended },
    });
    expect(ev).toHaveLength(1);
    expect(ev[0]!.payload).toMatchObject({ subscriptionId: existing.id, endsAt: addVnMonths(oldEnds, 1).toISOString() });
    expect(await prisma.auditLog.count({ where: { action: "plan.subscription.extended", targetUserId: teacher } })).toBe(1);
  });

  it("hai đơn khác nhau của cùng người về cùng lúc ⇒ một dòng, endsAt = +2 tháng", async () => {
    const teacher = await makeTeacher();
    const a = await planOrder(teacher, "pro", "month");
    const b = await planOrder(teacher, "pro", "month");
    const before = Date.now();
    const results = await Promise.all([a.ipn(), b.ipn()]);
    expect(results.map((r) => r.result)).toEqual(["paid", "paid"]);
    const subs = await purchasesOf(teacher);
    expect(subs).toHaveLength(1);
    const s = subs[0]!;
    expect(s.startsAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(s.endsAt.getTime()).toBe(addVnMonths(addVnMonths(s.startsAt, 1), 1).getTime());
  });

  it("hai giao dịch cấp gói cho cùng người chạy song song ⇒ đơn sau chờ đơn trước, không thành hai dòng", async () => {
    const teacher = await makeTeacher();
    const a = await planOrder(teacher, "pro", "month");
    const b = await planOrder(teacher, "pro", "month");
    // Rào: cả hai giao dịch đã mở rồi mới cùng gọi applyPlanPurchase, để các truy vấn đọc đan xen thật.
    let arrived = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const run = (order: { id: string; userId: string; planPriceId: string | null }) =>
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1`;
        if (++arrived === 2) release();
        await gate;
        return applyPlanPurchase({ id: order.id, userId: order.userId, planPriceId: order.planPriceId! }, tx);
      });
    const out = await Promise.all([run(a.order), run(b.order)]);
    expect(out.map((o) => o.kind).sort()).toEqual(["extended", "started"]);
    const subs = await purchasesOf(teacher);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.endsAt.getTime()).toBe(addVnMonths(addVnMonths(subs[0]!.startsAt, 1), 1).getTime());
  });

  it("thuê bao Pro đã huỷ hoặc của gói khác thì không gia hạn mà tạo dòng mới", async () => {
    const teacher = await makeTeacher();
    const cancelled = await makeSub("pro", { userId: teacher }, "purchase", new Date(Date.now() - DAY), new Date(Date.now() + 20 * DAY));
    await prisma.subscription.update({ where: { id: cancelled.id }, data: { cancelledAt: new Date() } });
    await makeSub("pro_plus", { userId: teacher }, "purchase", new Date(Date.now() - DAY), new Date(Date.now() + 20 * DAY));
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    await ipn();
    const created = await prisma.subscription.findUniqueOrThrow({ where: { orderId: order.id } });
    expect(created.id).not.toBe(cancelled.id);
    expect(await purchasesOf(teacher)).toHaveLength(3);
  });

  it("(d) đang dùng thử cá nhân ⇒ gói mua bắt đầu từ lúc hết dùng thử", async () => {
    const teacher = await makeTeacher();
    await makeSub("trial_individual", { userId: teacher }, "trial", new Date(Date.now() - DAY), TRIAL_ENDS_AT);
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    await ipn();
    const s = await prisma.subscription.findUniqueOrThrow({ where: { orderId: order.id } });
    expect(s.startsAt.toISOString()).toBe("2027-02-28T17:00:00.000Z");
    expect(s.endsAt.toISOString()).toBe(addVnMonths(TRIAL_ENDS_AT, 1).toISOString());

    // Mua thêm một tháng nữa khi gói mua chưa bắt đầu ⇒ vẫn gia hạn chính dòng đó.
    const second = await planOrder(teacher, "pro", "month");
    await second.ipn();
    const subs = await purchasesOf(teacher);
    expect(subs).toHaveLength(1);
    expect(subs[0]!.endsAt.toISOString()).toBe(addVnMonths(addVnMonths(TRIAL_ENDS_AT, 1), 1).toISOString());
  });

  it("(e) đang dùng thử của tổ chức ⇒ cũng bắt đầu từ ngày hết dùng thử", async () => {
    const teacher = await makeTeacher();
    const org = await makeOrg("o");
    await prisma.user.update({ where: { id: teacher }, data: { organizationId: org.id } });
    await makeSub("org_trial", { organizationId: org.id }, "trial", new Date(Date.now() - DAY), TRIAL_ENDS_AT);
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    await ipn();
    const s = await prisma.subscription.findUniqueOrThrow({ where: { orderId: order.id } });
    expect(s.startsAt.toISOString()).toBe("2027-02-28T17:00:00.000Z");
    expect(s.userId).toBe(teacher);
    expect(s.organizationId).toBeNull();
  });

  it("(f) đơn gói có số tiền lệch ⇒ amount_mismatch, không dòng, đơn vẫn pending", async () => {
    const teacher = await makeTeacher();
    const { order, ipn } = await planOrder(teacher, "pro", "month");
    expect(await ipn(1)).toEqual({ result: "amount_mismatch", orderId: order.id });
    expect(await purchasesOf(teacher)).toHaveLength(0);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("pending");
  });
});
