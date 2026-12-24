import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import {
  TRIAL_ENDS_AT,
  checkUsageQuota,
  coverageEnd,
  getActiveSubscriptions,
  getEffectivePlan,
  getPlanSubjectKind,
  plansEnabled,
} from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getSepayPgConfig } from "@/lib/sepayPg";
import { formatDate } from "@/lib/datetime";
import {
  buildComparisonRows,
  lastDayText,
  meterPercent,
  meterText,
  sourceText,
  trialNote,
  type PagePlan,
} from "@/lib/planPage";
import PlanBuyButton from "./PlanBuyButton";

export const metadata: Metadata = { title: "Gói của tôi" };

export const dynamic = "force-dynamic";

export default async function GoiPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; cancelled?: string }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?callbackUrl=/me/goi");
  if (!plansEnabled()) notFound();
  if ((await getPlanSubjectKind(userId)) !== "teaching") notFound();

  const sp = await searchParams;
  const now = new Date();

  const [effective, active, upcoming, dbPlans, gateway, oral, storage, user] = await Promise.all([
    getEffectivePlan(userId, now),
    getActiveSubscriptions(userId, now),
    prisma.subscription.findMany({
      where: { userId, cancelledAt: null, startsAt: { gt: now } },
      include: { plan: true },
      orderBy: { startsAt: "asc" },
    }),
    prisma.plan.findMany({
      where: { isPublic: true, active: true },
      include: { prices: { where: { active: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    getSepayPgConfig(),
    checkUsageQuota({ userId }, "ai_oral.monthly_attempts", { increment: 0 }),
    checkUsageQuota({ userId }, "storage.mb", { increment: 0 }),
    prisma.user.findUnique({ where: { id: userId }, select: { organization: { select: { name: true } } } }),
  ]);

  const orgName = user?.organization?.name ?? null;
  const sameSource = effective ? active.filter((s) => s.planKey === effective.planKey && s.scope === effective.scope) : [];
  const endsAt = effective ? coverageEnd(sameSource, now) ?? effective.endsAt : null;
  const isTrial = effective?.source === "trial";

  const purchasedPlanKeys = new Set<string>();
  for (const s of active) if (s.source === "purchase" && s.scope === "individual") purchasedPlanKeys.add(s.planKey);
  for (const s of upcoming) if (s.source === "purchase") purchasedPlanKeys.add(s.plan.key);

  const plans: PagePlan[] = dbPlans.map((p) => ({
    key: p.key,
    name: p.name,
    sortOrder: p.sortOrder,
    entitlements: (p.entitlements ?? {}) as Record<string, unknown>,
    prices: p.prices.map((pr) => ({ id: pr.id, period: pr.period, amountVnd: pr.amountVnd })),
  }));
  const rows = buildComparisonRows({
    plans,
    currentPlanKey: effective?.planKey ?? null,
    currentPaidSortOrder: effective && !isTrial ? effective.sortOrder : null,
    purchasedPlanKeys,
    gatewayConfigured: gateway !== null,
  });

  const meters = [
    { title: "Vấn đáp AI", unit: "lượt", q: oral },
    { title: "Dung lượng", unit: "MB", q: storage },
  ];

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
      <h1 className="text-h1">Gói tài khoản</h1>

      {sp.paid === "1" && (
        <p className="banner-success mt-4">
          Limio đã nhận thanh toán. Gói mới sẽ hiện ở đây sau vài giây; nếu chưa thấy, thầy/cô tải lại trang.
        </p>
      )}
      {sp.cancelled === "1" && (
        <p className="banner-info mt-4">Thanh toán chưa hoàn tất. Thầy/cô có thể thử lại bất cứ lúc nào.</p>
      )}

      <section className="card mt-6">
        <h2 className="text-h3">Gói đang dùng</h2>
        {effective ? (
          <>
            <p className="text-h2 mt-1">{effective.planName}</p>
            <p className="text-meta mt-1">{sourceText(effective.scope, orgName)}</p>
            {endsAt && <p className="text-meta">Dùng đến hết ngày {lastDayText(endsAt)}</p>}
          </>
        ) : (
          <p className="text-h2 mt-1">Miễn phí</p>
        )}
        {upcoming.map((s) => (
          <p key={s.id} className="text-meta mt-1">
            Gói {s.plan.name} bắt đầu từ {formatDate(s.startsAt)}
          </p>
        ))}
      </section>

      <section className="card mt-6">
        <h2 className="text-h3">Mức đã dùng tháng này</h2>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          {meters.map(({ title, unit, q }) => (
            <div key={title}>
              <p className="text-body">
                {title}: {meterText(q.used, q.limit)} {unit}
              </p>
              {q.source === "organization" && (
                <p className="text-caption">(quỹ chung của {q.organizationName ?? orgName ?? "tổ chức"})</p>
              )}
              <div className="mt-1 h-2 w-full overflow-hidden rounded bg-gray-200 dark:bg-gray-700">
                <div className="h-full bg-brand-600" style={{ width: `${meterPercent(q.used, q.limit)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="text-meta mt-4">
          Token AI:{" "}
          <Link href="/me/ai-tokens" className="underline">
            Xem ở trang Token AI
          </Link>
          . Mỗi lượt vấn đáp AI của học viên trừ token vào ví của thầy/cô (người tạo đề); hết token thì học viên chưa bắt đầu được lượt mới.
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-h3">So sánh các gói</h2>
        {isTrial && <p className="text-meta mt-1">{trialNote(lastDayText(TRIAL_ENDS_AT))}</p>}
        {gateway === null && (
          <p className="text-meta mt-1">Thanh toán trực tuyến chưa mở. Thầy/cô liên hệ Limio để nâng cấp.</p>
        )}
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          {rows.map((r) => (
            <div key={r.key} className="card flex flex-col">
              <h3 className="text-h4">{r.name}</h3>
              {r.currentLabel && <p className="text-meta font-medium">{r.currentLabel}</p>}
              {r.priceLines.length > 0 && r.buttons.length === 0 && (
                <div className="mt-1">
                  {r.priceLines.map((line) => (
                    <p key={line} className="text-body font-medium">
                      {line}
                    </p>
                  ))}
                </div>
              )}
              {r.widerNote && <p className="text-meta mt-1">{r.widerNote}</p>}
              <dl className="mt-3 flex-1 space-y-2">
                {r.limits.map((l) => (
                  <div key={l.key}>
                    <dt className="text-caption">{l.label}</dt>
                    <dd className="text-body">{l.value}</dd>
                  </div>
                ))}
              </dl>
              {r.buttons.length > 0 && (
                <div className="mt-4 space-y-2">
                  {r.buttons.map((b) => (
                    <PlanBuyButton key={b.priceId} planPriceId={b.priceId} label={b.label} priceText={b.priceText} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
