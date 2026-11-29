import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";

const { sendTemplatedEmail } = vi.hoisted(() => ({ sendTemplatedEmail: vi.fn() }));
vi.mock("../../email/templates", async (orig) => ({
  ...(await orig<typeof import("../../email/templates")>()),
  sendTemplatedEmail,
}));

import { sendPlanExpiryReminders } from "../reminders";
import { makeOrg, makeTeacher, seedFlagsAndPlans } from "./planFixtures";

const DAY = 24 * 3600_000;
const oldEnv = process.env.PLANS_ENABLED;

beforeEach(async () => {
  process.env.PLANS_ENABLED = "1";
  await prisma.organization.deleteMany();
  await seedFlagsAndPlans();
  sendTemplatedEmail.mockReset().mockResolvedValue({ delivered: true, loggedOnly: false });
});
afterEach(() => {
  if (oldEnv === undefined) delete process.env.PLANS_ENABLED;
  else process.env.PLANS_ENABLED = oldEnv;
});

async function makeSub(planKey: string, where: { userId?: string; organizationId?: string }, startsAt: Date, endsAt: Date) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  return prisma.subscription.create({
    data: { planId: plan.id, userId: where.userId ?? null, organizationId: where.organizationId ?? null, source: "purchase", startsAt, endsAt },
  });
}

const planMails = () => sendTemplatedEmail.mock.calls.filter((c) => c[0].key === "plan.expiring");
const reminderEvents = (subId: string) =>
  prisma.learningEvent.findMany({ where: { eventType: LearningEventType.PlanSubscriptionReminderSent, eventKey: { startsWith: `plan.subscription.reminder:${subId}:` } } });

describe("sendPlanExpiryReminders", () => {
  it("còn 14 ngày ⇒ 1 email; chạy lại cùng ngày vẫn 1", async () => {
    const t = await makeTeacher();
    const now = new Date();
    const sub = await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 10 * DAY));
    expect((await sendPlanExpiryReminders(prisma, now)).sent).toBe(1);
    expect(planMails()).toHaveLength(1);
    expect(planMails()[0]![0].variables.daysLeft).toBe(10);
    expect((await sendPlanExpiryReminders(prisma, now)).sent).toBe(0);
    expect(planMails()).toHaveLength(1);
    const ev = await reminderEvents(sub.id);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.eventKey).toBe(`plan.subscription.reminder:${sub.id}:14`);
  });

  it("còn 3 ngày ⇒ email mốc 3", async () => {
    const t = await makeTeacher();
    const now = new Date();
    const sub = await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 2 * DAY));
    await sendPlanExpiryReminders(prisma, now);
    expect(planMails()).toHaveLength(1);
    expect((await reminderEvents(sub.id))[0]!.eventKey).toBe(`plan.subscription.reminder:${sub.id}:3`);
  });

  it("đã mua gói nối tiếp ⇒ không nhắc dòng cũ", async () => {
    const t = await makeTeacher();
    const now = new Date();
    await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 5 * DAY));
    await makeSub("pro", { userId: t }, new Date(now.getTime() + 5 * DAY), new Date(now.getTime() + 200 * DAY));
    await sendPlanExpiryReminders(prisma, now);
    expect(planMails()).toHaveLength(0);
  });

  it("gói tổ chức ⇒ gửi mọi OrgAdmin", async () => {
    const org = await makeOrg("nhac");
    const a1 = await makeTeacher("a1");
    const a2 = await makeTeacher("a2");
    await prisma.organizationAdmin.createMany({ data: [{ organizationId: org.id, userId: a1 }, { organizationId: org.id, userId: a2 }] });
    const now = new Date();
    const sub = await makeSub("pro", { organizationId: org.id }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 8 * DAY));
    expect((await sendPlanExpiryReminders(prisma, now)).sent).toBe(2);
    expect(planMails()).toHaveLength(2);
    expect(planMails()[0]![0].variables.renewText).toContain("liên hệ Limio");
    expect(await reminderEvents(sub.id)).toHaveLength(1);
  });

  it("email không gửi được ⇒ không ghi sự kiện, ngày sau thử lại", async () => {
    const t = await makeTeacher();
    const now = new Date();
    const sub = await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 10 * DAY));
    sendTemplatedEmail.mockResolvedValue({ delivered: false, loggedOnly: false });
    await sendPlanExpiryReminders(prisma, now);
    expect(await reminderEvents(sub.id)).toHaveLength(0);
  });

  it("tầng gói tắt ⇒ skipped", async () => {
    delete process.env.PLANS_ENABLED;
    expect(await sendPlanExpiryReminders(prisma, new Date())).toEqual({ sent: 0, skipped: true });
    expect(planMails()).toHaveLength(0);
  });
});
