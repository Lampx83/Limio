import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Home } from "lucide-react";
import { listPublishedCourses, listCatalogSectionsForDisplay } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { isFree, formatPrice } from "@/lib/formatPrice";
import { DiscountBadge, PriceStrike } from "@/components/PriceTag";
import { htmlToPlainText } from "@/lib/richText";
import { getPaymentEnabled } from "@/lib/site-settings";
import { EmptyState } from "@/components/ui";
import JsonLd from "@/components/JsonLd";
import CatalogSpaces from "@/components/space/CatalogSpaces";
import { getCatalogSpaces, getSpaceCourseSlugs, listCatalogSpaceOptions } from "@/lib/space/catalogSpaces";
import { orderBySlugs } from "@/lib/space/catalogSpaceConfig";
import { courseLanguageLabel, courseLevelLabel } from "@/lib/courseLabels";
import { getT, getUiLang } from "@/lib/i18n/server";
import type { UiLang } from "@/lib/i18n/core";
import type { MessageKey } from "@/lib/i18n/dict";
import { absoluteUrl, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: {
    searchParams: Promise<{ category?: string; level?: string; language?: string; q?: string; space?: string }>;
  }
): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const t = await getT();
  // Thứ tự cố định (không theo thứ tự user gõ) để `?q=a&level=b` và
  // `?level=b&q=a` ra cùng một canonical.
  const qs = new URLSearchParams();
  for (const k of ["q", "category", "level", "language", "space"] as const) {
    if (searchParams[k]) qs.set(k, searchParams[k]!);
  }
  const filtered = qs.toString().length > 0;

  return pageMetadata({
    title: t("catalog.list.title"),
    description: t("catalog.list.metaDescription"),
    // Canonical tự trỏ chính nó. Trỏ bản đã lọc về `/catalog` trong khi vẫn
    // `noindex` là hai chỉ thị đá nhau — Google khuyên không trộn; ở đây chỉ cần
    // một tín hiệu: đừng index bản đã lọc.
    path: filtered ? `/catalog?${qs}` : "/catalog",
    // Mỗi tổ hợp filter × từ khoá là một URL khác nhưng cùng tập nội dung. Để
    // index hết thì hàng trăm biến thể tự chia nhau thứ hạng của `/catalog`.
    // `noindex` nhưng vẫn `follow` (xem pageMetadata) nên crawler đi tiếp được
    // vào từng trang khoá học.
    noIndex: filtered,
  });
}

async function getDistinctCategories(): Promise<string[]> {
  const rows = await prisma.course.findMany({
    where: { status: "published", category: { not: null } },
    select: { category: true },
    distinct: ["category"],
  });
  return rows
    .map((r) => r.category)
    .filter((c): c is string => !!c)
    .sort();
}

export default async function CatalogPage(
  props: {
    searchParams: Promise<{ category?: string; level?: string; language?: string; q?: string; space?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const t = await getT();
  const lang = await getUiLang();
  // Lọc theo space: chỉ nhận space đang có trong danh sách chọn (slug lạ bị bỏ qua như không lọc).
  const spaceOptions = await listCatalogSpaceOptions();
  const activeSpace = spaceOptions.find((o) => o.slug === searchParams.space) ?? null;
  const spaceSlugs = activeSpace ? await getSpaceCourseSlugs(activeSpace.slug) : undefined;
  const hasFilter =
    !!(searchParams.q || searchParams.level || searchParams.language || searchParams.category || activeSpace);

  const session = await auth();
  const isInstructor = (session?.user?.roles ?? []).includes("instructor");

  const [{ items: found }, categories, paymentEnabled, sections, catalogSpaces] = await Promise.all([
    listPublishedCourses({
      category: searchParams.category,
      level: searchParams.level,
      language: searchParams.language,
      q: searchParams.q,
      // Lọc theo space truyền thẳng danh sách khoá vào truy vấn (không lọc sau trên 20 khoá đầu).
      ...(spaceSlugs ? { slugs: spaceSlugs, limit: 50 } : {}),
    }),
    getDistinctCategories(),
    getPaymentEnabled(),
    // Section curated chỉ có ý nghĩa trên trang catalog mặc định — có filter/search
    // thì chuyển về list phẳng kết quả tìm kiếm như trước, nên bỏ qua query này.
    hasFilter ? Promise.resolve([]) : listCatalogSectionsForDisplay(),
    hasFilter ? Promise.resolve([]) : getCatalogSpaces(),
  ]);

  // Lọc theo space: xếp theo thứ tự khoá trong space (Quyển 1→5), không theo ngày xuất bản như danh sách thường.
  const items = spaceSlugs ? orderBySlugs(found, spaceSlugs) : found;

  // Học viên đã ghi danh bấm vào khoá của mình từ Catalog thì phải rơi đúng
  // trang mà menu "Khoá học của tôi" đã đưa họ tới (/learn/[slug]), thay vì
  // dừng lại ở trang giới thiệu — 2 đường vào cùng 1 route.
  const allCourseIds = new Set(
    [...items, ...sections.flatMap((s) => s.courses)].map((c) => c.id),
  );
  const enrolledCourseIds =
    session?.user?.id && allCourseIds.size > 0
      ? new Set(
          (
            await prisma.enrollment.findMany({
              where: {
                userId: session.user.id,
                courseId: { in: Array.from(allCourseIds) },
                status: { notIn: ["dropped", "refunded"] },
              },
              select: { courseId: true },
            })
          ).map((e) => e.courseId),
        )
      : new Set<string>();

  // Build active-filter chips so user sees what's filtering even khi drawer đóng.
  const activeChips: Array<{ label: string; clearHref: string }> = [];
  const baseParams = (omit: keyof typeof searchParams) => {
    const p = new URLSearchParams();
    for (const k of ["q", "level", "language", "category", "space"] as const) {
      if (k !== omit && searchParams[k]) p.set(k, searchParams[k]!);
    }
    const qs = p.toString();
    return qs ? `/catalog?${qs}` : "/catalog";
  };
  if (searchParams.q) activeChips.push({ label: `"${searchParams.q}"`, clearHref: baseParams("q") });
  if (searchParams.level)
    activeChips.push({ label: courseLevelLabel(searchParams.level, lang), clearHref: baseParams("level") });
  if (searchParams.language)
    activeChips.push({ label: courseLanguageLabel(searchParams.language, lang), clearHref: baseParams("language") });
  if (searchParams.category)
    activeChips.push({ label: searchParams.category, clearHref: baseParams("category") });
  if (activeSpace) activeChips.push({ label: activeSpace.name, clearHref: baseParams("space") });

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 lg:px-6 pb-24 lg:pb-12">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: t("catalog.home"), path: "/" },
            { name: t("catalog.courses"), path: "/catalog" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: t("catalog.list.jsonLdName"),
            numberOfItems: items.length,
            itemListElement: items.map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: absoluteUrl(`/catalog/${c.slug}`),
              name: c.title,
            })),
          },
        ]}
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {session?.user?.id ? (
            <nav aria-label={t("catalog.list.breadcrumbAria")} className="flex items-center gap-1.5 text-meta">
              <Link
                href={isInstructor ? "/instructor/dashboard" : "/me/dashboard"}
                className="flex items-center gap-1.5 hover:text-[rgb(var(--text))]"
              >
                <Home size={13} />
                {t("catalog.home")}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[rgb(var(--text))]">{t("catalog.list.crumb")}</span>
            </nav>
          ) : (
            <span className="chip-brand">{t("catalog.list.crumb")}</span>
          )}
          <h1 className="mt-3 h-display text-h1">{t("catalog.list.title")}</h1>
          <p className="mt-2 text-meta">
            {items.length > 0
              ? t("catalog.list.count", { n: items.length })
              : t("catalog.list.none")}
          </p>
        </div>
      </div>

      {/* Filters — collapsible on mobile via <details>, inline on lg+ */}
      <details
        className="group mt-8 rounded-2xl border border-token bg-[rgb(var(--surface))] shadow-card lg:open"
        open
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 lg:cursor-default">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span aria-hidden>🔍</span>
            {t("catalog.list.filters")}
            {activeChips.length > 0 && (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-700">
                {activeChips.length}
              </span>
            )}
          </span>
          <span className="text-xs text-faint lg:hidden group-open:rotate-180 transition-transform">▾</span>
        </summary>

        <form className="flex flex-wrap gap-3 border-t border-token p-4" action="/catalog">
          <div className="relative flex-1 min-w-[220px]">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden>
              🔍
            </span>
            <input
              name="q"
              defaultValue={searchParams.q ?? ""}
              placeholder={t("catalog.list.searchPlaceholder")}
              className="input pl-9"
              aria-label={t("catalog.list.searchAria")}
            />
          </div>
          <select
            name="level"
            defaultValue={searchParams.level ?? ""}
            className="select max-w-[160px]"
            aria-label={t("catalog.list.levelAria")}
          >
            <option value="">{t("catalog.list.anyLevel")}</option>
            <option value="beginner">{courseLevelLabel("beginner", lang)}</option>
            <option value="intermediate">{courseLevelLabel("intermediate", lang)}</option>
            <option value="advanced">{courseLevelLabel("advanced", lang)}</option>
          </select>
          <select
            name="language"
            defaultValue={searchParams.language ?? ""}
            className="select max-w-[160px]"
            aria-label={t("catalog.list.languageAria")}
          >
            <option value="">{t("catalog.list.anyLanguage")}</option>
            <option value="vi">{courseLanguageLabel("vi", lang)}</option>
            <option value="en">{courseLanguageLabel("en", lang)}</option>
          </select>
          {spaceOptions.length > 0 && (
            <select
              name="space"
              defaultValue={activeSpace?.slug ?? ""}
              className="select max-w-[200px]"
              aria-label={t("catalog.list.spaceAria")}
            >
              <option value="">{t("catalog.list.anySpace")}</option>
              {spaceOptions.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          {categories.length > 0 && (
            <select
              name="category"
              defaultValue={searchParams.category ?? ""}
              className="select max-w-[180px]"
              aria-label={t("catalog.list.categoryAria")}
            >
              <option value="">{t("catalog.list.anyCategory")}</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <button className="btn-primary">{t("catalog.list.apply")}</button>
          {hasFilter && (
            <Link href="/catalog" className="btn-ghost btn-sm">
              {t("catalog.list.clear")}
            </Link>
          )}
        </form>
      </details>

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" role="list" aria-label={t("catalog.list.activeFilters")}>
          {activeChips.map((c, i) => (
            <Link
              key={i}
              href={c.clearHref}
              role="listitem"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
              aria-label={t("catalog.list.removeFilter", { label: c.label })}
              prefetch={false}
            >
              {c.label}
              <span aria-hidden>×</span>
            </Link>
          ))}
        </div>
      )}

      {/* Dẫn sang trang chủ của từng space (ẩn khi đang lọc/tìm kiếm để kết quả không bị đẩy xuống) */}
      {!hasFilter && (
        <CatalogSpaces
          spaces={catalogSpaces}
          title={t("catalog.spaces.title")}
          sub={t("catalog.spaces.sub")}
          openLabel={(n) => t("catalog.spaces.open", { n })}
          viewAllLabel={t("catalog.spaces.viewAll")}
          freeLabel={t("catalog.free")}
        />
      )}

      {/* Results */}
      {items.length === 0 ? (
        <div className="mt-12">
          <EmptyState
            icon="🔎"
            title={t("catalog.list.emptyTitle")}
            description={t("catalog.list.emptyDesc")}
            actions={hasFilter ? [{ label: t("catalog.list.seeAll"), href: "/catalog" }] : undefined}
          />
        </div>
      ) : !hasFilter && sections.length > 0 ? (
        <div className="mt-10 space-y-12">
          {sections.map((section, i) => (
            <section
              key={section.id}
              className={i > 0 ? "border-t border-token pt-10" : ""}
            >
              <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-6 w-1.5 shrink-0 rounded-full bg-brand-gradient" aria-hidden />
                  <h2 className="h-display text-h3">{section.title}</h2>
                </div>
                <span className="text-meta">{t("catalog.list.sectionCount", { n: section.courses.length })}</span>
              </div>
              <CourseGrid
                courses={section.courses}
                paymentEnabled={paymentEnabled}
                enrolledCourseIds={enrolledCourseIds}
                t={t}
                lang={lang}
              />
            </section>
          ))}
        </div>
      ) : (
        <CourseGrid
          courses={items}
          paymentEnabled={paymentEnabled}
          enrolledCourseIds={enrolledCourseIds}
          t={t}
          lang={lang}
          className="mt-8"
        />
      )}
    </main>
  );
}

interface CourseCardData {
  id: string;
  slug: string;
  title: string;
  description: string;
  level: string;
  category: string | null;
  language: string;
  coverUrl?: string | null;
  personalizationEnabled: boolean;
  priceCents: number | null;
  originalPriceCents?: number | null;
  currency: string;
  cheapestAccessPlan: { priceCents: number; currency: string } | null;
}

function CourseGrid({
  courses,
  paymentEnabled,
  enrolledCourseIds,
  t,
  lang,
  className = "",
}: {
  courses: CourseCardData[];
  paymentEnabled: boolean;
  enrolledCourseIds: Set<string>;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  lang: UiLang;
  className?: string;
}) {
  return (
    <ul className={`grid gap-5 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {courses.map((c, idx) => {
        const enrolled = enrolledCourseIds.has(c.id);
        return (
        <li
          key={c.id}
          className="animate-fade-in-up"
          style={{ animationDelay: `${Math.min(idx * 40, 280)}ms` }}
        >
          <Link
            href={enrolled ? `/learn/${c.slug}` : `/catalog/${c.slug}`}
            className="card-hover group block h-full"
            prefetch={false}
          >
            {/* Đầu thẻ: ảnh bìa của khoá; chưa có bìa thì dùng mẫu bìa chung (nền thương hiệu + biểu tượng sách). */}
            <div
              className="relative -m-5 mb-4 h-44 overflow-hidden rounded-t-xl bg-brand-gradient"
              data-testid={c.coverUrl ? "course-cover" : "course-cover-default"}
            >
              {c.coverUrl ? (
                <>
                  {/* Nền mờ cùng ảnh để bìa dọc (sách) hay ngang đều nằm gọn, không bị cắt. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.coverUrl} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-xl" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.coverUrl} alt="" loading="lazy" className="relative mx-auto block h-full max-w-full object-contain py-3 drop-shadow-lg" />
                </>
              ) : (
                <>
                  <div className="absolute inset-0 bg-hero-grid opacity-30" style={{ backgroundSize: "16px 16px" }} aria-hidden />
                  <BookOpen className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 text-white/60" aria-hidden />
                </>
              )}
              {c.language && (
                <span className="absolute right-3 top-3 rounded-md bg-white/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700 shadow-sm backdrop-blur">
                  {c.language}
                </span>
              )}
            </div>

            {(c.level || c.category) && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {c.level && (
                  <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                    {courseLevelLabel(c.level, lang)}
                  </span>
                )}
                {c.category && (
                  <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-muted">{c.category}</span>
                )}
              </div>
            )}

            <h3 className="text-base font-semibold leading-snug transition-colors group-hover:text-brand-600">
              {c.title}
            </h3>
            <p className="mt-2 line-clamp-3 text-sm text-muted">{htmlToPlainText(c.description)}</p>

            {c.personalizationEnabled && (
              <div className="mt-3 flex items-center gap-1.5">
                <span
                  className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700"
                  title={t("catalog.personalizationHint")}
                >
                  🤖 {t("catalog.personalization")}
                </span>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-token pt-3 text-xs">
              {enrolled ? (
                <span className="font-semibold text-success-600">{t("catalog.list.enrolled")}</span>
              ) : paymentEnabled && c.cheapestAccessPlan ? (
                <span className="flex flex-wrap items-baseline gap-x-1.5 font-semibold text-accent-600">
                  <PriceStrike originalCents={c.originalPriceCents} saleCents={c.cheapestAccessPlan.priceCents} currency={c.cheapestAccessPlan.currency} />
                  {t("catalog.from", {
                    price: formatPrice(c.cheapestAccessPlan.priceCents, c.cheapestAccessPlan.currency),
                  })}
                  <DiscountBadge originalCents={c.originalPriceCents} saleCents={c.cheapestAccessPlan.priceCents} />
                </span>
              ) : paymentEnabled && !isFree(c.priceCents) ? (
                <span className="flex flex-wrap items-baseline gap-x-1.5 font-semibold text-accent-600">
                  <PriceStrike originalCents={c.originalPriceCents} saleCents={c.priceCents} currency={c.currency} />
                  {formatPrice(c.priceCents!, c.currency)}
                  <DiscountBadge originalCents={c.originalPriceCents} saleCents={c.priceCents} />
                </span>
              ) : (
                <span className="font-semibold text-success-600">{t("catalog.free")}</span>
              )}
              <span className="ml-auto font-semibold text-brand-600 group-hover:text-brand-700">
                {enrolled ? t("catalog.list.continue") : t("catalog.list.viewDetails")}
              </span>
            </div>
          </Link>
        </li>
        );
      })}
    </ul>
  );
}
