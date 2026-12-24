import type { Metadata } from "next";
import { CourseFlipbookLink, CourseHeroCover } from "@/components/course/CourseHeroBook";
import { bookForCourse } from "@/lib/books";
import { taughtByNames } from "@/lib/taughtBy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { canAccessProtectedMedia, getCourseDetail, CourseError, isUserEnrolled, minutesOf } from "@feedbackme/core-lms";
import { visibleOutline } from "@/lib/courseOutline";
import { getLeaderboard } from "@feedbackme/core-gamification";
import { auth } from "@/lib/auth";
import EnrollButton, { type AccessPlanOption } from "@/components/EnrollButton";
import EnrollNudgeAction from "@/components/EnrollNudgeAction";
import { LockedLessonLink, LockedLessonsProvider } from "@/components/catalog/LockedLessons";
import SafeHtml from "@/components/SafeHtml";
import CourseLeaderboardCard from "@/components/CourseLeaderboardCard";
import { htmlToPlainText, plainToRichHtml } from "@/lib/richText";
import JsonLd from "@/components/JsonLd";
import { SITE_NAME, breadcrumbJsonLd, courseJsonLd, fitTitle, isThinCourse, pageMetadata } from "@/lib/seo";
import { isFree, formatPrice } from "@/lib/formatPrice";
import { DiscountBadge, PriceBlock, PriceStrike } from "@/components/PriceTag";
import { getPaymentEnabled, getSiteSetting } from "@/lib/site-settings";
import { getConfiguredPaymentProviders } from "@/lib/paymentProviders";
import { LessonVideoBadge, StickyMobileCTA } from "@/components/ui";
import { Lock, Play } from "lucide-react";
import { getSpaceForCourseSlug, spaceHomePath } from "@/lib/space/resolve";
import { getT, getUiLang } from "@/lib/i18n/server";
import { summarizeLessonVideos } from "@/lib/lessonVideo";
import { courseLanguageLabel, courseLevelLabel, modulePrefix } from "@/lib/courseLabels";
import { courseLanding } from "@/lib/courseLanding";

export const dynamic = "force-dynamic";

/**
 * Đây là trang đích cho truy vấn kiểu "khoá học <chủ đề>" nên phải tự khai
 * title/description/canonical — không thì nó thừa hưởng title chung của site và
 * mọi khoá học trông giống hệt nhau trên SERP và khi dán link vào Zalo/Facebook.
 *
 * Chỉ khoá đã publish mới được index: bản nháp chỉ chủ khoá xem được, còn với
 * khách `getCourseDetail` trả 404 — query nhẹ ở đây không include modules vì
 * `generateMetadata` chạy thêm một lần nữa ngoài page.
 */
export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const course = await prisma.course.findUnique({
    where: { slug: params.slug },
    select: {
      title: true,
      description: true,
      category: true,
      language: true,
      coverUrl: true,
      status: true,
      publishedAt: true,
      updatedAt: true,
    },
  });
  const t = await getT();
  if (!course) return { title: t("catalog.detail.notFound"), robots: { index: false } };

  const space = await getSpaceForCourseSlug(params.slug);
  const base = pageMetadata({
    title: course.title,
    description:
      htmlToPlainText(course.description ?? "") ||
      (course.category
        ? t("catalog.detail.metaDescriptionCat", { title: course.title, category: course.category, site: SITE_NAME })
        : t("catalog.detail.metaDescription", { title: course.title, site: SITE_NAME })),
    path: `/catalog/${params.slug}`,
    // Khoá thuộc một space: link gửi đi mang nhận diện của space (ảnh /<space>/og) thay vì ảnh Limio mặc định.
    image: space ? `${spaceHomePath(space)}/og` : (course.coverUrl ?? courseLanding(params.slug, "en")?.image),
    type: "website",
    locale: course.language === "en" ? "en_US" : undefined,
    noIndex: course.status !== "published" || isThinCourse(course),
  });
  if (!space) return base;
  return {
    ...base,
    title: { absolute: fitTitle(`${course.title} | ${space.name} · ${space.titleSuffix}`, `${course.title} | ${space.name}`, course.title) },
    openGraph: { ...base.openGraph, siteName: `${space.name} × ${space.titleSuffix}` },
  };
}

export default async function CourseDetailPage(
  props: {
    params: Promise<{ slug: string }>;
    searchParams?: Promise<{ paywall?: string; locked?: string; cancelled?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const t = await getT();
  const lang = await getUiLang();
  const showPaywall = searchParams?.paywall === "1";
  const showCancelled = searchParams?.cancelled === "1";
  const [session, paymentEnabled, space] = await Promise.all([
    auth(),
    getPaymentEnabled(),
    getSpaceForCourseSlug(params.slug),
  ]);
  let found;
  try {
    found = await getCourseDetail(params.slug, session?.user?.id ?? null);
  } catch (e) {
    if (e instanceof CourseError && e.code === "not_found") notFound();
    throw e;
  }
  // Trang khoá là mặt công khai: chương và bài ẩn không liệt kê, không đếm.
  const course = { ...found, modules: visibleOutline(found.modules) };

  // Mirrors the lesson page's gate: a public course opens every lesson to anyone,
  // but only once published.
  const publiclyReadable = course.publicAccess && course.status === "published";

  // "Giảng dạy bởi": trường Tác giả của khoá nếu có, không thì giảng viên chính — xem taughtByNames.
  const taughtBy = taughtByNames(course);

  const totalLessons = course.modules.reduce((s, m) => s + m.lessons.length, 0);

  // Enrollment check + weekly/all-time leaderboard đều chỉ cần course.id/session,
  // không phụ thuộc nhau — chạy song song thay vì nối đuôi để rút ngắn thời gian
  // loading.tsx hiển thị khi chuyển trang từ catalog.
  const [enrolled, weeklyLeaderboard, allTimeLeaderboard, accessPlans, paymentProviders] = await Promise.all([
    session?.user?.id ? isUserEnrolled(session.user.id, course.id) : Promise.resolve(false),
    getLeaderboard({
      scope: "course",
      period: "weekly",
      courseId: course.id,
      viewerId: session?.user?.id ?? null,
      limit: 8,
    }),
    getLeaderboard({
      scope: "course",
      period: "all_time",
      courseId: course.id,
      viewerId: session?.user?.id ?? null,
      limit: 8,
    }),
    paymentEnabled
      ? prisma.courseAccessPlan.findMany({
          where: { courseId: course.id, isActive: true },
          orderBy: { priceCents: "asc" },
          select: { id: true, label: true, durationMonths: true, priceCents: true, currency: true },
        })
      : Promise.resolve([] as AccessPlanOption[]),
    // Chỉ hỏi cổng nào đã cấu hình khi trang thật sự có nút thanh toán (bật thanh toán toàn hệ thống).
    paymentEnabled ? getConfiguredPaymentProviders().catch(() => []) : Promise.resolve([]),
  ]);

  // Sách lật của khoá: chỉ treo nút cho người mà trang đọc sẽ cho vào (cùng phép kiểm quyền với /read).
  const canReadBook =
    bookForCourse(params.slug) !== null && !!session?.user?.id && (await canAccessProtectedMedia(session.user.id, [course.id]));

  const cheapestPlan = accessPlans[0];
  // Thanh toán đã bật nhưng chưa cổng nào cấu hình (chưa có pháp nhân để đăng ký VNPay…): bán bằng chuyển khoản + mã
  // kích hoạt, nên không hiện nút thanh toán lỗi mà hiện hướng dẫn do admin đặt (payment.transfer_instructions).
  const noGateway = paymentEnabled && paymentProviders.length === 0;
  const transferInstructions = noGateway ? await getSiteSetting("payment.transfer_instructions") : null;
  const priceLabel = !paymentEnabled
    ? t("catalog.free")
    : cheapestPlan
      ? t("catalog.from", { price: formatPrice(cheapestPlan.priceCents, cheapestPlan.currency) })
      : !isFree(course.priceCents)
        ? formatPrice(course.priceCents!, course.currency)
        : t("catalog.free");

  // Giá bán hiệu lực (gói rẻ nhất, hoặc giá phẳng) — để so với giá gốc khi hiện khuyến mãi.
  const saleCents = cheapestPlan?.priceCents ?? (isFree(course.priceCents) ? null : course.priceCents);
  const saleCurrency = cheapestPlan?.currency ?? course.currency;

  // Banner "chưa đăng ký" trong section Nội dung khóa học đã có đủ message +
  // action (Đăng ký ngay / liên hệ giáo viên) — sidebar không lặp lại nút nữa.
  const showEnrollNudge = !enrolled && !publiclyReadable && course.modules.length > 0;
  // Trang giới thiệu riêng (nếu có): link qua lại giữa hai trang công khai giúp Google thấy cả hai.
  const landing = courseLanding(params.slug, lang);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 lg:px-6 pb-28 lg:pb-10">
      {/* Bản nháp (chủ khoá xem trước) không khai schema: không có gì để lên SERP. */}
      {course.status === "published" && (
        <JsonLd
          data={[
            breadcrumbJsonLd([
              { name: t("catalog.home"), path: "/" },
              { name: t("catalog.courses"), path: "/catalog" },
              { name: course.title, path: `/catalog/${params.slug}` },
            ]),
            courseJsonLd({
              slug: params.slug,
              title: course.title,
              description:
                htmlToPlainText(course.description ?? "") ||
                t("catalog.detail.metaDescription", { title: course.title, site: SITE_NAME }),
              language: course.language,
              level: course.level,
              category: course.category,
              coverUrl: course.coverUrl ?? landing?.image,
              priceCents: cheapestPlan?.priceCents ?? course.priceCents,
              currency: cheapestPlan?.currency ?? course.currency,
              publishedAt: course.publishedAt,
              paymentEnabled,
              instructors: taughtBy,
              modules: course.modules.map((m) => m.title),
            }),
          ]}
        />
      )}
      {space ? (
        <Link href={`${spaceHomePath(space)}#courses`} className="link inline-flex items-center gap-1 text-sm">
          ← {space.name}
        </Link>
      ) : (
        <Link href="/catalog" className="link inline-flex items-center gap-1 text-sm">
          ← {t("catalog.backToCatalog")}
        </Link>
      )}

      {/* Paywall notice */}
      {showPaywall && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-5 py-4">
          <span className="text-xl"></span>
          <div className="flex-1">
            <p className="text-sm font-semibold text-danger-700">{t("catalog.detail.paywallTitle")}</p>
            <p className="text-xs text-danger-600">
              {t("catalog.detail.paywallBody")}
            </p>
          </div>
        </div>
      )}

      {/* Thanh toán Stripe bị huỷ giữa chừng — không phải lỗi, chỉ nhắc có thể thử lại */}
      {showCancelled && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-token bg-base-50 px-5 py-4">
          <div className="flex-1">
            <p className="text-sm font-semibold">{t("catalog.detail.cancelledTitle")}</p>
            <p className="text-xs text-muted">{t("catalog.detail.cancelledBody")}</p>
          </div>
        </div>
      )}

      {/* Hero */}
      <header className="relative mt-4 overflow-hidden rounded-2xl bg-brand-gradient p-8 text-white shadow-card-hover sm:p-10">
        <div className="absolute inset-0 bg-hero-grid opacity-20" style={{ backgroundSize: "20px 20px" }} aria-hidden />
        {/* Ảnh bìa cột phải như banner trang học (chỉ từ lg); khoá không có bìa thì cột chữ chiếm cả bề ngang như cũ. */}
        <div className="relative flex items-start gap-8">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {course.level && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                {courseLevelLabel(course.level, lang)}
              </span>
            )}
            {course.category && (
              <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur">
                {course.category}
              </span>
            )}
            {course.language !== "vi" && (
              <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur">
                {courseLanguageLabel(course.language, lang)}
              </span>
            )}
            {course.status !== "published" && (
              <span className="inline-flex items-center rounded-full bg-accent-400/90 px-2.5 py-0.5 text-xs font-semibold text-accent-900">
                {course.status}
              </span>
            )}
            {/* Học viên chỉ cần biết khi khoá CÓ phản hồi cá nhân hoá; nhãn
                "khoá thường" không giúp họ quyết định gì. */}
            {course.personalizationEnabled && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-brand-700"
                title={t("catalog.personalizationHint")}
              >
                🤖 {t("catalog.personalization")}
              </span>
            )}
            {publiclyReadable && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-brand-700"
                title={t("catalog.detail.publicHint")}
              >
                🌐 {t("catalog.detail.public")}
              </span>
            )}
          </div>
          <h1 className="mt-4 h-display text-3xl font-bold leading-tight sm:text-5xl">
            {course.title}
          </h1>
          {taughtBy.length > 0 && (
            <p className="mt-3 text-sm text-white/85">
              <span className="opacity-70">{t("catalog.detail.taughtBy")}</span>{" "}
              <span className="font-medium">
                {taughtBy.join(", ")}
              </span>
            </p>
          )}

          {/* Stats — price + enroll moved to sticky sidebar below */}
          <div className="mt-6 flex flex-wrap gap-3">
            <HeroStat label={t("catalog.detail.statModules")} value={course.modules.length} />
            <HeroStat label={t("catalog.detail.statLessons")} value={totalLessons} />
            {paymentEnabled && (
              <div className="rounded-xl bg-white/15 px-4 py-2 backdrop-blur">
                <div className="text-xs uppercase tracking-wide opacity-70">{t("catalog.detail.tuition")}</div>
                <div className="flex flex-wrap items-baseline gap-x-2 text-lg font-bold tabular-nums">
                  <PriceStrike originalCents={course.originalPriceCents} saleCents={saleCents} currency={saleCurrency} className="text-sm" />
                  {priceLabel}
                  <DiscountBadge originalCents={course.originalPriceCents} saleCents={saleCents} />
                </div>
              </div>
            )}
          </div>

          {landing && (
            <p className="mt-4 text-sm">
              <Link href={landing.path} className="font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">
                {t("catalog.detail.landing")} →
              </Link>
            </p>
          )}

          {canReadBook && (
            <div className="mt-5">
              <CourseFlipbookLink courseSlug={params.slug} label={t("course.readBook")} />
            </div>
          )}
        </div>
        <CourseHeroCover url={course.coverUrl} />
        </div>
      </header>

      {/* Mô tả khóa học — tách khỏi hero gradient cho dễ đọc */}
      {course.description?.trim() && (
        <section className="card mt-6">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-faint">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden />
            {t("catalog.detail.about")}
          </div>
          <SafeHtml
            html={plainToRichHtml(course.description)}
            className="prose max-w-none text-base leading-relaxed text-token"
          />
        </section>
      )}

      {/* Sticky mobile CTA — desktop dùng sidebar */}
      {course.status === "published" && (
        <StickyMobileCTA
          label={t("reader.mainActions")}
          primary={paymentEnabled ? priceLabel : course.title}
          secondary={
            enrolled
              ? t("catalog.detail.alreadyEnrolled")
              : t("catalog.detail.moduleLessonCount", { modules: course.modules.length, lessons: totalLessons })
          }
          action={
            course.enrollMode === "invite_only" && !enrolled ? (
              <span className="text-sm text-muted">{t("catalog.detail.inviteNeeded")}</span>
            ) : (
              <EnrollButton
                courseId={course.id}
                slug={params.slug}
                alreadyEnrolled={enrolled}
                priceCents={course.priceCents}
                originalPriceCents={course.originalPriceCents}
                currency={course.currency}
                paymentEnabled={paymentEnabled}
                accessPlans={accessPlans}
                paymentProviders={paymentProviders}
                noGateway={noGateway}
                transferInstructions={transferInstructions}
                hidePrice
              />
            )
          }
        />
      )}

      <div className="mt-10 grid gap-8 lg:grid-cols-3">
        {/* Curriculum — main column */}
        <section className="lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold">{t("catalog.detail.curriculum")}</h2>
            <span className="text-xs text-faint">
              {t("catalog.detail.moduleLessonCount", { modules: course.modules.length, lessons: totalLessons })}
            </span>
          </div>

          {showEnrollNudge && (
            /* Trực quan hơn hẳn dòng chữ xám nhỏ trước đây — nói trước một
               lần, thay vì để người ta tự suy ra từ việc bấm mà không có gì
               xảy ra. Banner "chưa đăng ký" gộp về đây thay vì nằm riêng ở
               đầu trang — một chỗ duy nhất, không lặp/mâu thuẫn với sidebar. */
            <div className="banner-info mt-3 flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4">
              <Lock className="h-5 w-5 shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {t("catalog.detail.notEnrolledTitle")}
                </p>
                {course.enrollMode === "invite_only" ? (
                  // invite_only không có nút đăng ký tự phục vụ nào để bấm —
                  // nói luôn cần gì ở đây thay vì mời bấm vào ngõ cụt.
                  <p className="text-xs">
                    {t("catalog.detail.contactTeacher")}
                  </p>
                ) : (
                  <p className="text-xs">
                    {t("catalog.detail.enrollToStart")}
                  </p>
                )}
              </div>
              {course.enrollMode !== "invite_only" && (
                // Cùng một banner cho cả khoá miễn phí lẫn có phí: câu chữ
                // không nhắc tới giá, nên đúng cho cả hai. EnrollNudgeAction tự
                // quyết — khoá miễn phí thì bấm là ghi danh luôn; khoá có phí
                // thì bấm "Đăng ký ngay" mở ngay tại chỗ ô giá + nhập mã kích
                // hoạt, không cuộn trang xuống sidebar (sidebar còn ẩn trên
                // mobile, cuộn-tới sẽ không tới đâu cả).
                <EnrollNudgeAction
                  courseId={course.id}
                  slug={params.slug}
                  priceCents={course.priceCents}
                  originalPriceCents={course.originalPriceCents}
                  currency={course.currency}
                  paymentEnabled={paymentEnabled}
                  accessPlans={accessPlans}
                  paymentProviders={paymentProviders}
                  noGateway={noGateway}
                  transferInstructions={transferInstructions}
                />
              )}
            </div>
          )}

          {course.modules.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-token p-10 text-center text-sm text-muted">
              {t("catalog.detail.noContent")}
            </div>
          ) : (
            <LockedLessonsProvider
              config={{
                courseId: course.id,
                slug: params.slug,
                inviteOnly: course.enrollMode === "invite_only",
                priceCents: course.priceCents,
                originalPriceCents: course.originalPriceCents,
                currency: course.currency,
                paymentEnabled,
                accessPlans,
                paymentProviders,
                noGateway,
                transferInstructions,
                trialLessons: course.modules.flatMap((mm) => mm.lessons.filter((ll) => ll.previewable).map((ll) => ({ id: ll.id, title: ll.title }))),
                labels: {
                  title: t("catalog.lock.title"),
                  body: t("catalog.lock.body"),
                  trial: t("catalog.lock.trial"),
                  inviteTitle: t("catalog.lock.inviteTitle"),
                  inviteBody: t("catalog.lock.inviteBody"),
                  close: t("catalog.lock.close"),
                  freeHint: t("catalog.lock.freeHint"),
                },
              }}
            >
            <ol className="mt-4 space-y-4">
              {course.modules.map((m, mi) => {
                const prefix = modulePrefix(m.title, mi);
                return (
                <li key={m.id} id={`module-${m.id}`} className="card">
                <header className="flex items-baseline justify-between gap-3 border-b border-token pb-3">
                  <h3 className="text-base font-semibold">
                    {prefix && <span className="mr-2 text-faint">{prefix}</span>}
                    {m.title}
                  </h3>
                  <span className="text-xs text-faint">
                    {t("catalog.detail.lessonCount", { n: m.lessons.length })}
                  </span>
                </header>
                <ol className="mt-3 space-y-2">
                  {m.lessons.map((l, li) => {
                    // Bài học thử miễn phí (người chưa ghi danh, khoá không mở công khai): làm nổi bật cả dòng để người xem thấy ngay chỗ vào thử.
                    const isTrial = l.previewable && !publiclyReadable && !enrolled;
                    return (
                    <li
                      key={l.id}
                      className={`flex items-start gap-3 rounded-lg px-2 py-1.5 ${isTrial ? "bg-brand-soft ring-1 ring-brand-200" : ""}`}
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-700 tabular-nums">
                        {li + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Anyone who can actually open the lesson gets a link.
                              Enrolled learners used to be excluded here, which left
                              them no way into a lesson from this page at all. */}
                          {enrolled || publiclyReadable || l.previewable ? (
                            <Link
                              href={`/learn/${params.slug}/lessons/${l.id}`}
                              className="text-sm font-medium text-brand-600 hover:underline"
                              prefetch={false}
                            >
                              {l.title}
                            </Link>
                          ) : (
                            /* Không để tên bài trơ ra như chữ chết: bấm vào là
                               cuộn xuống ô đăng ký, kèm ổ khoá để biết vì sao
                               nó không mở ra bài. */
                            <LockedLessonLink
                              title={l.title}
                              tooltip={t("catalog.detail.lockedLesson")}
                              className="inline-flex items-center gap-2 text-sm text-muted hover:text-default"
                            >
                              {/* Ổ khoá to, nét đậm, màu hổ phách (không khung) để nhìn ra ngay bài nào đang khoá. */}
                              <Lock className="h-[18px] w-[18px] shrink-0 text-warning-600" strokeWidth={2.5} aria-hidden data-testid="lesson-lock" />
                              {l.title}
                            </LockedLessonLink>
                          )}
                          {/* Nút "Học thử" nổi bật (bấm vào là mở bài). Khoá mở công khai thì không cần: chip ở banner đã nói một lần. */}
                          {isTrial && (
                            <Link
                              href={`/learn/${params.slug}/lessons/${l.id}`}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-700"
                              data-testid="lesson-trial"
                            >
                              <Play className="h-3 w-3 fill-current" aria-hidden />
                              {t("catalog.detail.preview")}
                            </Link>
                          )}
                          {(() => {
                            // Surface which lessons carry a lecture video, and how
                            // long it runs — otherwise the list gives no hint that
                            // some entries are 45 minutes of video and others a read.
                            // getCourseDetail already returns only visible video items.
                            const v = summarizeLessonVideos(
                              l.contentItems.map((c) => ({ lessonId: l.id, payload: c.payload })),
                            ).get(l.id);
                            if (!v) return null;
                            const mins = minutesOf(v.durationSec);
                            return (
                              <LessonVideoBadge
                                label={t("learn.video.has")}
                                duration={mins ? t("learn.minutes", { n: mins }) : null}
                              />
                            );
                          })()}
                        </div>
                        {l.skillTags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {/* Learners see the skill's human name; the code is
                                an internal identifier and reads as noise here. */}
                            {l.skillTags.map((tag) => (
                              <span
                                key={tag.skill.code}
                                title={tag.skill.code}
                                className="inline-flex rounded-full bg-[rgb(var(--surface-muted))] px-2 py-0.5 text-[11px] text-faint"
                              >
                                {tag.skill.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                    );
                  })}
                </ol>
                </li>
                );
              })}
            </ol>
            </LockedLessonsProvider>
          )}
        </section>

        {/* Sidebar TOC */}
        <aside className="lg:col-span-1">
          <div className="sticky top-20 space-y-4">
            {course.status === "published" &&
              // Banner "chưa đăng ký"/"liên hệ giáo viên" ở section Nội dung
              // khóa học đã đủ message + action rồi — không lặp lại nút ở
              // đây. Card này chỉ còn lý do tồn tại khi có gì để hiện: học
              // phí, hoặc nút đăng ký (đã enrolled, hoặc chưa có nudge ở trên).
              ((paymentEnabled && (accessPlans.length > 0 || !isFree(course.priceCents))) ||
                !showEnrollNudge) && (
                <div className="card scroll-mt-24" id="dang-ky">
                  {/* Có accessPlans: EnrollButton tự hiện giá từng gói trong
                      picker — flat "Học phí" ở đây sẽ trùng lặp/gây hiểu nhầm
                      là chỉ có 1 mức giá. */}
                  {paymentEnabled && accessPlans.length === 0 && !isFree(course.priceCents) && (
                    <div className="mb-3">
                      <div className="text-xs uppercase tracking-wide text-faint">
                        {t("catalog.detail.tuition")}
                      </div>
                      <PriceBlock align="left" originalCents={course.originalPriceCents} saleCents={course.priceCents!} currency={course.currency} />
                    </div>
                  )}
                  {!showEnrollNudge && (
                    <EnrollButton
                      courseId={course.id}
                      slug={params.slug}
                      alreadyEnrolled={enrolled}
                      priceCents={course.priceCents}
                originalPriceCents={course.originalPriceCents}
                      currency={course.currency}
                      paymentEnabled={paymentEnabled}
                      accessPlans={accessPlans}
                      paymentProviders={paymentProviders}
                      noGateway={noGateway}
                      transferInstructions={transferInstructions}
                    />
                  )}
                </div>
              )}
            {/* Bảng xếp hạng đứng SAU thẻ đăng ký: học viên chưa ghi danh phải thấy nút vào học trước, không phải cuộn qua bảng. */}
            <CourseLeaderboardCard
              courseId={course.id}
              weekly={weeklyLeaderboard}
              allTime={allTimeLeaderboard}
            />
          </div>
        </aside>
      </div>
    </main>
  );
}

function HeroStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white/15 px-4 py-2 backdrop-blur">
      <div className="text-xs uppercase tracking-wide opacity-70">{label}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}
