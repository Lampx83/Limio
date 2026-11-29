/**
 * Email nhắc gói sắp hết hạn (docs/tieu-chi/goi-tai-khoan.md): mốc 14 và 3 ngày trước `coverageEnd`
 * của chủ thể (người hoặc tổ chức). Chỉ nhắc dòng cuối chuỗi (`endsAt = coverageEnd`) để người đã
 * mua nối tiếp không bị nhắc dòng cũ. Gửi trước, chỉ ghi sự kiện chống lặp khi email đã đi.
 */
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { emitEvent } from "../learning/events";
import { sendTemplatedEmail } from "../email/templates";
import { plansEnabled } from "./config";
import { coverageEnd } from "./coverage";

const DAY_MS = 24 * 3600_000;
const VN_OFFSET_MS = 7 * 3600_000;

export type SendPlanExpiryRemindersResult = { sent: number; skipped?: true };

function dayVn(d: Date): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

/** Số ngày lịch giờ VN từ ngày của `now` tới ngày của `end` (còn thời gian trong ngày cuối thì ít nhất 1). */
function daysLeft(end: Date, now: Date): number {
  const dayOf = (d: Date) => Math.floor((d.getTime() + VN_OFFSET_MS) / DAY_MS);
  return Math.max(1, dayOf(end) - dayOf(now));
}

export async function sendPlanExpiryReminders(
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<SendPlanExpiryRemindersResult> {
  if (!plansEnabled()) return { sent: 0, skipped: true };
  const baseUrl = (process.env.NEXTAUTH_URL || "https://limio.vn").replace(/\/$/, "");
  const win14 = new Date(now.getTime() + 14 * DAY_MS);
  const win3 = new Date(now.getTime() + 3 * DAY_MS);

  const candidates = await db.subscription.findMany({
    where: { cancelledAt: null, endsAt: { gt: now, lte: win14 } },
    include: { plan: { select: { key: true, name: true } } },
  });

  const coverageCache = new Map<string, Date | null>();
  async function coverageOf(subject: { userId: string | null; organizationId: string | null }) {
    const k = subject.organizationId ? `o:${subject.organizationId}` : `u:${subject.userId}`;
    if (!coverageCache.has(k)) {
      const rows = await db.subscription.findMany({
        where: {
          cancelledAt: null,
          endsAt: { gt: now },
          ...(subject.organizationId
            ? { organizationId: subject.organizationId }
            : { userId: subject.userId, organizationId: null }),
        },
        select: { startsAt: true, endsAt: true },
      });
      coverageCache.set(k, coverageEnd(rows, now));
    }
    return coverageCache.get(k) ?? null;
  }

  let sent = 0;
  for (const sub of candidates) {
    try {
      const end = await coverageOf(sub);
      if (!end || end.getTime() !== sub.endsAt.getTime()) continue;
      const daysBefore: 14 | 3 = end.getTime() <= win3.getTime() ? 3 : 14;
      const eventKey = `plan.subscription.reminder:${sub.id}:${daysBefore}`;
      if (await db.learningEvent.findUnique({ where: { eventKey }, select: { id: true } })) continue;

      const isOrg = !!sub.organizationId;
      const recipients = isOrg
        ? (
            await db.organizationAdmin.findMany({
              where: { organizationId: sub.organizationId! },
              select: { user: { select: { id: true, email: true } } },
            })
          ).map((a) => a.user)
        : sub.userId
          ? [await db.user.findUnique({ where: { id: sub.userId }, select: { id: true, email: true } })]
          : [];

      let recordedFor: string | null = null;
      let delivered = 0;
      for (const u of recipients) {
        if (!u?.email) continue;
        try {
          const mail = await sendTemplatedEmail({
            key: "plan.expiring",
            to: u.email,
            organizationId: sub.organizationId,
            variables: {
              planName: sub.plan.name,
              daysLeft: daysLeft(end, now),
              endsAt: dayVn(end),
              renewText: isOrg
                ? "Thầy/cô liên hệ Limio để gia hạn gói của tổ chức."
                : `Thầy/cô gia hạn tại: ${baseUrl}/me/goi`,
            },
          });
          if (mail.delivered || mail.loggedOnly) {
            delivered++;
            recordedFor ??= u.id;
          }
        } catch {
          // best-effort: một email lỗi không chặn người khác
        }
      }
      if (!recordedFor) continue;
      await emitEvent(
        recordedFor,
        LearningEventType.PlanSubscriptionReminderSent,
        { subscriptionId: sub.id, planKey: sub.plan.key, daysBefore },
        { eventKey },
        db,
      );
      sent += delivered;
    } catch {
      continue;
    }
  }
  return { sent };
}
