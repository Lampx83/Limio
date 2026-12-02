import Link from "next/link";
import { prisma } from "@feedbackme/db";
import { coverageEnd, plansEnabled } from "@feedbackme/core-lms";
import { daysLeftVn, pickDisplayPlan, shouldShowExpiryBanner } from "@/lib/planExpiry";

/**
 * Thanh báo "Gói ... còn n ngày" cho người giảng dạy khi mọi gói (cá nhân và tổ chức) sắp hết liên tục.
 * Layout chỉ gắn khi `getPlansMenu` (lib/plansMenu.ts) cho true, nên ở đây không tra lại vai.
 * Hai truy vấn (tổ chức của người dùng, các thuê bao còn hạn); lỗi thì không hiện gì, không làm hỏng trang.
 */
export default async function PlanExpiryBanner({ userId }: { userId: string }) {
  try {
    if (!plansEnabled()) return null;
    const now = new Date();
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
    if (!user) return null;
    const subs = await prisma.subscription.findMany({
      where: {
        cancelledAt: null,
        endsAt: { gt: now },
        OR: [{ userId }, ...(user.organizationId ? [{ organizationId: user.organizationId }] : [])],
      },
      select: { startsAt: true, endsAt: true, plan: { select: { name: true, sortOrder: true } } },
    });
    const active = subs
      .filter((s) => s.startsAt.getTime() <= now.getTime())
      .map((s) => ({ planName: s.plan.name, sortOrder: s.plan.sortOrder, endsAt: s.endsAt }));
    const plan = pickDisplayPlan(active);
    if (!plan) return null;
    const end = coverageEnd(subs, now);
    if (!end || !shouldShowExpiryBanner(end, now)) return null;
    return (
      <div className="banner-warning mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body" role="status">
        <span>
          Gói {plan.planName} của thầy/cô còn {daysLeftVn(end, now)} ngày.
        </span>
        <Link href="/me/goi" className="font-medium underline">
          Xem gói
        </Link>
      </div>
    );
  } catch (e) {
    console.error("[plan-expiry-banner] failed", e instanceof Error ? e.message : e);
    return null;
  }
}
