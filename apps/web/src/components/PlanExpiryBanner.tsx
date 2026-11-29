import Link from "next/link";
import { prisma } from "@feedbackme/db";
import { coverageEnd, getActiveSubscriptions, getEffectivePlan, getPlanSubjectKind, plansEnabled } from "@feedbackme/core-lms";
import { daysLeftVn, shouldShowExpiryBanner } from "@/lib/planExpiry";

/**
 * Thanh báo "Gói ... còn n ngày" cho người giảng dạy khi mọi gói (cá nhân và tổ chức) sắp hết liên tục.
 * Không truy vấn khi tầng gói tắt hoặc người này không phải người giảng dạy.
 */
export default async function PlanExpiryBanner({ userId }: { userId: string }) {
  if (!plansEnabled()) return null;
  const now = new Date();
  if ((await getPlanSubjectKind(userId)) !== "teaching") return null;
  const active = await getActiveSubscriptions(userId, now);
  if (active.length === 0) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
  const subs = await prisma.subscription.findMany({
    where: {
      cancelledAt: null,
      endsAt: { gt: now },
      OR: [{ userId }, ...(user?.organizationId ? [{ organizationId: user.organizationId }] : [])],
    },
    select: { startsAt: true, endsAt: true },
  });
  const end = coverageEnd(subs, now);
  if (!end || !shouldShowExpiryBanner(end, now)) return null;
  const plan = await getEffectivePlan(userId, now);
  return (
    <div className="banner-warning mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body" role="status">
      <span>
        Gói {plan?.planName ?? active[0]!.planName} của thầy/cô còn {daysLeftVn(end, now)} ngày.
      </span>
      <Link href="/me/goi" className="font-medium underline">
        Xem gói
      </Link>
    </div>
  );
}
