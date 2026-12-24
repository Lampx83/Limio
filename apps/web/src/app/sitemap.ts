import { unstable_cache } from "next/cache";
import type { MetadataRoute } from "next";
import { prisma } from "@feedbackme/db";
import { absoluteUrl, isThinCourse } from "@/lib/seo";
import { models3dOf } from "@/lib/ar/models3d";
import models3d from "@/lib/ar/models3d.json";
import { IDIOMS_LANDING_LANGUAGES, IDIOMS_SLUG, idiomsLandingPath } from "@/lib/idiomsLanding";
import { VI_IDIOMS_PATH, VI_IDIOMS_SLUG } from "@/lib/vietnameseIdiomsLanding";
import { IDIOMS_BOOK_COUNT, idiomsBookLessons, idiomsSitemapPaths } from "@/lib/idiomsBooks";

/** Mọi bài thuộc 36 Book English Idioms (mã bài lấy từ bảng đã in mã QR trong sách). */
const IDIOMS_BOOK_LESSON_IDS = Array.from({ length: IDIOMS_BOOK_COUNT }, (_, i) => idiomsBookLessons(i + 1).map((l) => l.lessonId)).flat();

/**
 * `/sitemap.xml`
 *
 * Chỉ liệt kê URL mà khách chưa đăng nhập mở được và trả về 200:
 *  - landing + catalog
 *  - `/catalog/[slug]` của mọi khoá đã publish (trang giới thiệu luôn công khai), trừ khoá thử và khoá mô tả quá ngắn (`isThinCourse`)
 *  - `/learn/[slug]/lessons/[id]` chỉ của khoá `publicAccess` — khoá khác sẽ
 *    redirect về signin, đưa vào sitemap là tự khai báo link hỏng với Google.
 *  - trang giới thiệu riêng của khoá (`/english-idioms`, `/vietnamese-idioms`; bản English có hai ngôn ngữ kèm
 *    hreflang) và trang nhân vật 3D `/3d/<khoá>/<mã>` của khoá đã publish.
 *  - trang công khai của từng Book English Idioms `/english-idioms/book-<n>` và từng thành ngữ `/english-idioms/book-<n>/<cụm>`
 *    (chữ thật của sách để Google lập chỉ mục; lastmod là ngày sửa bài học thật).
 *  Không đưa sách lật `/read/…`: cần đăng nhập.
 *
 * Sinh động từ DB nên khoá mới publish có mặt ngay, không cần deploy lại.
 */

// `force-dynamic` + `unstable_cache` thay vì `export const revalidate`: route
// này nằm ngoài cây layout nên không thừa hưởng `force-dynamic` của root, và
// Next sẽ cố prerender nó lúc build — đập vào Postgres trong lúc build image,
// đúng cái mà root layout đang tránh. Cache 1 giờ để crawler ghé liên tục cũng
// chỉ tốn một lượt query.
export const dynamic = "force-dynamic";

// Google bỏ qua sitemap > 50.000 URL. Khoá học thì không bao giờ tới ngưỡng đó,
// nhưng bài học của một trường lớn thì có — cắt ở đây để file luôn hợp lệ.
const MAX_LESSON_URLS = 20_000;

const getSitemapRows = unstable_cache(
  async () => {
    const [courses, publicLessons, idiomLessons] = await Promise.all([
      prisma.course.findMany({
        where: { status: "published" },
        select: { slug: true, title: true, description: true, updatedAt: true, publishedAt: true, publicAccess: true },
        orderBy: { publishedAt: "desc" },
      }),
      prisma.lesson.findMany({
        where: {
          isHidden: false,
          // module ẩn thì khách mở bài chỉ thấy trang trống (notFound sau khi đã gửi 200)
          module: { isHidden: false, course: { status: "published", publicAccess: true } },
        },
        select: {
          id: true,
          updatedAt: true,
          module: { select: { course: { select: { slug: true } } } },
        },
        orderBy: { updatedAt: "desc" },
        take: MAX_LESSON_URLS,
      }),
      // Bài của các Book English Idioms mà khách đọc được qua trang /english-idioms/book-<n> (khoá đã đăng, bài và module không ẩn).
      prisma.lesson.findMany({
        where: { id: { in: IDIOMS_BOOK_LESSON_IDS }, isHidden: false, module: { isHidden: false, course: { slug: IDIOMS_SLUG, status: "published" } } },
        select: { id: true, updatedAt: true },
      }),
    ]);
    // Mô tả chỉ dùng để xét khoá quá mỏng; không giữ trong cache.
    return { courses: courses.map(({ title, description, ...c }) => ({ ...c, thin: isThinCourse({ title, description }) })), publicLessons, idiomLessons };
  },
  ["sitemap-public-urls-2"],
  { revalidate: 3600, tags: ["sitemap"] },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  let courses: Awaited<ReturnType<typeof getSitemapRows>>["courses"] = [];
  let publicLessons: Awaited<ReturnType<typeof getSitemapRows>>["publicLessons"] = [];
  let idiomLessons: Awaited<ReturnType<typeof getSitemapRows>>["idiomLessons"] = [];
  try {
    ({ courses, publicLessons, idiomLessons } = await getSitemapRows());
  } catch (err) {
    // DB chập chờn thì trả sitemap tối thiểu còn hơn 500: Search Console đánh
    // dấu sitemap lỗi và ngừng đọc, mất luôn cả những URL vẫn còn tốt.
    console.error("[sitemap] không đọc được URL từ DB:", err);
  }

  // `lastModified: now` cho mọi trang tĩnh = nói với Google "trang nào cũng vừa
  // đổi" ở mỗi lần crawl; sau vài lần nó học được rằng trường này nói dối và bỏ
  // qua luôn. Trang catalog thật sự đổi khi có khoá học đổi → lấy mốc đó.
  // `unstable_cache` làm Date thành chuỗi nên ép lại.
  const latestCourseChange = courses.reduce<Date | undefined>((latest, c) => {
    const d = c.updatedAt ?? c.publishedAt;
    if (!d) return latest;
    const t = new Date(d);
    return !latest || t > latest ? t : latest;
  }, undefined);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: latestCourseChange ?? now, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/catalog"), lastModified: latestCourseChange ?? now, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/learning"), lastModified: latestCourseChange ?? now, changeFrequency: "weekly", priority: 0.8 },
    // Trang giới thiệu hệ thống (file tĩnh trong public/gioi-thieu).
    { url: absoluteUrl("/gioi-thieu"), changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/xp-guide"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/dieu-khoan"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/bao-mat"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/hoan-tien"), changeFrequency: "yearly", priority: 0.2 },
  ];

  const courseRoutes: MetadataRoute.Sitemap = courses.filter((c) => !c.thin).map((c) => ({
    url: absoluteUrl(`/catalog/${c.slug}`),
    lastModified: c.updatedAt ?? c.publishedAt ?? now,
    changeFrequency: "weekly",
    // Khoá mở công khai đọc được toàn bộ nội dung → giá trị SEO cao hơn hẳn
    // khoá chỉ có trang giới thiệu.
    priority: c.publicAccess ? 0.8 : 0.7,
  }));

  const lessonRoutes: MetadataRoute.Sitemap = publicLessons.map((l) => ({
    url: absoluteUrl(`/learn/${l.module.course.slug}/lessons/${l.id}`),
    lastModified: l.updatedAt ?? now,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const published = new Map(courses.map((c) => [c.slug, c]));
  const idioms = published.get(IDIOMS_SLUG);
  const idiomsLastMod = idioms ? (idioms.updatedAt ?? idioms.publishedAt ?? undefined) : undefined;
  // Hai bản ngôn ngữ là hai URL, mỗi URL khai cả nhóm hreflang (Google yêu cầu khai hai chiều).
  const languages = Object.fromEntries(
    Object.entries(IDIOMS_LANDING_LANGUAGES).map(([l, p]) => [l, absoluteUrl(p)]),
  );
  const landingRoutes: MetadataRoute.Sitemap = idioms
    ? (["en", "vi"] as const).map((lang) => ({
        url: absoluteUrl(idiomsLandingPath(lang)),
        ...(idiomsLastMod ? { lastModified: idiomsLastMod } : {}),
        changeFrequency: "weekly",
        priority: 0.9,
        alternates: { languages },
      }))
    : [];

  const viIdioms = published.get(VI_IDIOMS_SLUG);
  const viLandingRoutes: MetadataRoute.Sitemap = viIdioms
    ? [
        {
          url: absoluteUrl(VI_IDIOMS_PATH),
          ...((viIdioms.updatedAt ?? viIdioms.publishedAt) ? { lastModified: (viIdioms.updatedAt ?? viIdioms.publishedAt)! } : {}),
          changeFrequency: "weekly" as const,
          priority: 0.9,
        },
      ]
    : [];

  // `unstable_cache` làm Date thành chuỗi; `idiomsSitemapPaths` nhận cả hai.
  const idiomBookRoutes: MetadataRoute.Sitemap = idiomsSitemapPaths(new Map(idiomLessons.map((l) => [l.id, l.updatedAt]))).map((r) => ({
    url: absoluteUrl(r.path),
    ...(r.lastModified ? { lastModified: r.lastModified } : {}),
    changeFrequency: "monthly" as const,
    priority: r.kind === "book" ? 0.8 : 0.6,
  }));

  const model3dRoutes: MetadataRoute.Sitemap = Object.keys(models3d)
    .filter((slug) => published.has(slug))
    .flatMap((slug) =>
      models3dOf(slug).map((m) => ({
        url: absoluteUrl(`/3d/${slug}/${m.id}`),
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
    );

  return [...staticRoutes, ...landingRoutes, ...viLandingRoutes, ...idiomBookRoutes, ...courseRoutes, ...model3dRoutes, ...lessonRoutes];
}
