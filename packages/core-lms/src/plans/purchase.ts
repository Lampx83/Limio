/**
 * Cấp gói khi IPN báo đơn mua gói đã trả (docs/tieu-chi/goi-tai-khoan.md §5.6, AC6).
 *
 * Chỉ gọi từ `settleGatewayPayment` (learning/orderPayment.ts), SAU lệnh lật đơn
 * `pending/failed → paid` trong cùng giao dịch: lệnh lật đó là chốt chống IPN gửi lặp, nên
 * hàm này không tự kiểm đơn đã xử lý chưa. Ghi thuê bao, `AuditLog` và sự kiện trong `tx`.
 */
import { LearningEventType } from "@feedbackme/shared-types";
import type { DbClient } from "../auth/tokens";
import { logAudit } from "../auth/audit";
import { emitEvent } from "../learning/events";
import { subscriptionPayload, subjectOf } from "./admin";
import { addVnMonths } from "./coverage";

const PERIOD_MONTHS: Record<string, number> = { month: 1, year: 12 };

/**
 * Ngày bắt đầu của gói mua: `max(now, endsAt xa nhất của thuê bao dùng thử còn hiệu lực)` của
 * chính người mua hoặc của `User.organizationId`. Mua khi đang dùng thử không làm mất ngày dùng thử.
 */
export async function planPurchaseStart(userId: string, now: Date, db: DbClient): Promise<Date> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
  const trial = await db.subscription.findFirst({
    where: {
      source: "trial",
      cancelledAt: null,
      startsAt: { lte: now },
      endsAt: { gt: now },
      OR: [{ userId }, ...(user?.organizationId ? [{ organizationId: user.organizationId }] : [])],
    },
    orderBy: { endsAt: "desc" },
    select: { endsAt: true },
  });
  return trial && trial.endsAt.getTime() > now.getTime() ? trial.endsAt : now;
}

export async function applyPlanPurchase(
  order: { id: string; userId: string; planPriceId: string },
  tx: DbClient,
  now: Date = new Date(),
): Promise<{ subscriptionId: string; kind: "started" | "extended"; startsAt: Date; endsAt: Date }> {
  // Hai đơn KHÁC nhau của cùng người về cùng lúc: chốt lật đơn không chặn được (mỗi đơn một dòng),
  // nên khoá theo người trong giao dịch để đơn sau thấy dòng đơn trước đã tạo/gia hạn. Khoá tự nhả khi giao dịch xong.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${order.userId}::text))`;
  const price = await tx.planPrice.findUniqueOrThrow({
    where: { id: order.planPriceId },
    include: { plan: { select: { id: true, key: true } } },
  });
  const months = PERIOD_MONTHS[price.period];
  if (!months) throw new Error(`applyPlanPurchase: chu kỳ không hỗ trợ ${price.period}`);
  const planKey = price.plan.key;
  const start = await planPurchaseStart(order.userId, now, tx);

  // Cùng gói, thuê bao CÁ NHÂN đã mua còn hạn (kể cả chưa bắt đầu vì chờ hết dùng thử) ⇒ gia hạn dòng đó.
  const existing = await tx.subscription.findFirst({
    where: {
      userId: order.userId,
      organizationId: null,
      planId: price.plan.id,
      source: "purchase",
      cancelledAt: null,
      endsAt: { gt: now },
    },
    orderBy: { endsAt: "desc" },
  });
  if (existing) {
    const from = existing.endsAt.getTime() > start.getTime() ? existing.endsAt : start;
    const newEndsAt = addVnMonths(from, months);
    // Ghi có điều kiện chưa huỷ: đua với lệnh huỷ của admin thì rơi xuống tạo dòng mới, tiền không mất.
    const { count } = await tx.subscription.updateMany({
      where: { id: existing.id, cancelledAt: null },
      data: { endsAt: newEndsAt },
    });
    if (count === 1) {
      const updated = { ...existing, endsAt: newEndsAt };
      await logAudit(
        {
          action: "plan.subscription.extended",
          actorUserId: order.userId,
          targetUserId: order.userId,
          payload: {
            subscriptionId: existing.id,
            planKey,
            orderId: order.id,
            period: price.period,
            oldEndsAt: existing.endsAt.toISOString(),
            newEndsAt: newEndsAt.toISOString(),
          },
        },
        tx,
      );
      await emitEvent(
        subjectOf(existing, order.userId),
        LearningEventType.PlanSubscriptionExtended,
        { ...subscriptionPayload(updated, planKey) },
        { eventKey: `plan.purchase:${order.id}` },
        tx,
      );
      return { subscriptionId: existing.id, kind: "extended", startsAt: existing.startsAt, endsAt: newEndsAt };
    }
  }

  const sub = await tx.subscription.create({
    data: {
      planId: price.plan.id,
      userId: order.userId,
      source: "purchase",
      startsAt: start,
      endsAt: addVnMonths(start, months),
      orderId: order.id,
    },
  });
  await logAudit(
    {
      action: "plan.subscription.purchased",
      actorUserId: order.userId,
      targetUserId: order.userId,
      payload: {
        subscriptionId: sub.id,
        planKey,
        orderId: order.id,
        period: price.period,
        startsAt: sub.startsAt.toISOString(),
        endsAt: sub.endsAt.toISOString(),
      },
    },
    tx,
  );
  await emitEvent(
    subjectOf(sub, order.userId),
    LearningEventType.PlanSubscriptionStarted,
    { ...subscriptionPayload(sub, planKey) },
    { eventKey: `plan.purchase:${order.id}` },
    tx,
  );
  return { subscriptionId: sub.id, kind: "started", startsAt: sub.startsAt, endsAt: sub.endsAt };
}
