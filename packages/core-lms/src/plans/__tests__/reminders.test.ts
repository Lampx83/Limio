import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";

const { sendTemplatedEmail } = vi.hoisted(() => ({ sendTemplatedEmail: vi.fn() }));
vi.mock("../../email/templates", async (orig) => ({
  ...(await orig<typeof import("../../email/templates")>()),
  sendTemplatedEmail,
}));

import { reminderCopy, sendPlanExpiryReminders } from "../reminders";
import { lastCoveredDayVn, vnIsoDay } from "../coverage";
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

async function makeSub(
  planKey: string,
  where: { userId?: string; organizationId?: string },
  startsAt: Date,
  endsAt: Date,
  source: "purchase" | "trial" = "purchase",
) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { key: planKey } });
  return prisma.subscription.create({
    data: { planId: plan.id, userId: where.userId ?? null, organizationId: where.organizationId ?? null, source, startsAt, endsAt },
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
    expect(ev[0]!.eventKey).toBe(`plan.subscription.reminder:${sub.id}:${vnIsoDay(sub.endsAt)}:14`);
    const v = planMails()[0]![0].variables;
    expect(v.endsAt).toBe(lastCoveredDayVn(sub.endsAt));
    expect(v.actionUrl).toMatch(/\/me\/goi$/);
    expect(v.orgName).toBe("");
    expect(v.headline).toBe("Gói Pro của thầy/cô còn 10 ngày");
    expect(v.renewText).toContain("cộng tiếp sau ngày hết hạn hiện tại");
  });

  it("đã nhắc, gia hạn cùng dòng, tới 14 ngày trước ngày hết mới ⇒ nhắc lại", async () => {
    const t = await makeTeacher();
    const now = new Date();
    const sub = await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 10 * DAY));
    expect((await sendPlanExpiryReminders(prisma, now)).sent).toBe(1);
    // Gia hạn (applyPlanPurchase kéo dài cùng dòng): ngày hết lùi 30 ngày.
    const newEnd = new Date(sub.endsAt.getTime() + 30 * DAY);
    await prisma.subscription.update({ where: { id: sub.id }, data: { endsAt: newEnd } });
    expect((await sendPlanExpiryReminders(prisma, now)).sent).toBe(0);
    const later = new Date(newEnd.getTime() - 13 * DAY);
    expect((await sendPlanExpiryReminders(prisma, later)).sent).toBe(1);
    expect(planMails()).toHaveLength(2);
    const keys = (await reminderEvents(sub.id)).map((e) => e.eventKey).sort();
    expect(keys).toEqual(
      [
        `plan.subscription.reminder:${sub.id}:${vnIsoDay(sub.endsAt)}:14`,
        `plan.subscription.reminder:${sub.id}:${vnIsoDay(newEnd)}:14`,
      ].sort(),
    );
  });

  it("dùng thử ⇒ không nói gia hạn, tiêu đề nói thời gian dùng thử", async () => {
    const t = await makeTeacher();
    const now = new Date();
    await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 10 * DAY), "trial");
    await sendPlanExpiryReminders(prisma, now);
    const v = planMails()[0]![0].variables;
    expect(v.headline).toBe("Thời gian dùng thử Limio của thầy/cô còn 10 ngày");
    expect(v.renewText).toBe(
      "Thầy/cô có thể chọn gói tại trang Gói tài khoản; gói mua bây giờ sẽ bắt đầu ngay khi hết dùng thử.",
    );
    expect(String(v.renewText)).not.toContain("gia hạn");
  });

  it("còn 3 ngày ⇒ email mốc 3", async () => {
    const t = await makeTeacher();
    const now = new Date();
    const sub = await makeSub("pro", { userId: t }, new Date(now.getTime() - 20 * DAY), new Date(now.getTime() + 2 * DAY));
    await sendPlanExpiryReminders(prisma, now);
    expect(planMails()).toHaveLength(1);
    expect((await reminderEvents(sub.id))[0]!.eventKey).toBe(`plan.subscription.reminder:${sub.id}:${vnIsoDay(sub.endsAt)}:3`);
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
    const v = planMails()[0]![0].variables;
    expect(v.renewText).toBe(`Thầy/cô liên hệ Limio để gia hạn gói của tổ chức ${org.name}.`);
    expect(v.orgName).toBe(org.name);
    expect(v.actionUrl).toBe("");
    expect(v.headline).toBe(`Gói Pro của tổ chức ${org.name} còn 8 ngày`);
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

describe("mẫu plan.expiring (fallback)", () => {
  it("gói cá nhân có nút tới trang gói; gói tổ chức không có nút, có tên tổ chức", async () => {
    const { renderTemplate } = await vi.importActual<typeof import("../../email/templates")>("../../email/templates");
    const own = await renderTemplate({
      key: "plan.expiring",
      variables: { headline: "Gói Pro của thầy/cô còn 14 ngày", planName: "Pro", orgName: "", daysLeft: 14, endsAt: "12/12/2026", renewText: "x", actionUrl: "https://limio.vn/me/goi" },
    });
    expect(own.subject).toBe("Gói Pro của thầy/cô còn 14 ngày");
    expect(own.html).toMatch(/<a [^>]*href="https:\/\/limio.vn\/me\/goi"/);
    expect(own.text).toContain("đến hết ngày 12/12/2026");
    expect(own.text).toContain("gói Miễn phí");
    expect(own.text).not.toContain("Free");
    const org = await renderTemplate({
      key: "plan.expiring",
      variables: { headline: "h", planName: "Pro", orgName: "Trường A", daysLeft: 3, endsAt: "12/12/2026", renewText: "y", actionUrl: "" },
    });
    expect(org.html).toContain("Trường A");
    expect(org.html).not.toContain("/me/goi");
    expect(org.text).not.toContain("Mở trang Gói tài khoản");
  });
});

describe("reminderCopy", () => {
  it("gói cá nhân do admin gán ⇒ không hứa gia hạn", () => {
    const c = reminderCopy({ planName: "Pro", daysLeft: 3, isTrial: false, isPurchase: false, orgName: null });
    expect(c.renewText).not.toContain("gia hạn");
  });
  it("dùng thử của tổ chức ⇒ liên hệ Limio, không gia hạn", () => {
    const c = reminderCopy({ planName: "Pro", daysLeft: 3, isTrial: true, isPurchase: false, orgName: "Trường A" });
    expect(c.headline).toBe("Thời gian dùng thử Limio của tổ chức Trường A còn 3 ngày");
    expect(c.renewText).toBe("Thầy/cô liên hệ Limio để chọn gói cho tổ chức Trường A.");
  });
});
