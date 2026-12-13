import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getT } from "@/lib/i18n/server";
import { model3dById } from "@/lib/ar/models3d";
import TurntableViewer from "@/components/ar/TurntableViewer";
import { frameUrls } from "@/lib/ar/turntable";
import { SITE_NAME, pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * Trang riêng của một nhân vật 3D xem 360° (không cần đăng nhập, không cần camera): `/3d/<khoá>/<mã>`, dùng làm link gửi tay hoặc mã QR.
 * Trang công khai nên cho Google index (có trong sitemap): người tìm "couch potato meaning" gặp trang này rồi đi tiếp vào khoá.
 */
export async function generateMetadata(props: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const params = await props.params;
  const m = model3dById(params.slug, params.id);
  if (!m) return { title: "360°", robots: { index: false, follow: false } };
  return pageMetadata({
    title: `${m.term} (360° view) – English Idioms`,
    description: `${m.term}: ${m.meaning}. Turn the 3D character all the way round, then learn more idioms free on ${SITE_NAME}.`,
    path: `/3d/${params.slug}/${params.id}`,
    image: frameUrls(m.base, 1, m.ext ?? "webp")[0],
    locale: "en_US",
  });
}

export default async function Model3dPage(props: { params: Promise<{ slug: string; id: string }> }) {
  const params = await props.params;
  const m = model3dById(params.slug, params.id);
  if (!m) notFound();
  const [t, course] = await Promise.all([
    getT(),
    prisma.course.findUnique({ where: { slug: params.slug }, select: { title: true, status: true } }).catch(() => null),
  ]);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 lg:px-6">
      <h1 className="text-h1">{m.term}</h1>
      <p className="text-meta text-muted mt-2">{m.meaning}</p>
      <div className="mt-4">
        <TurntableViewer base={`${base}${m.base}`} frames={m.frames} ext={m.ext} label={`${t("practice.ar.view3d.label")}: ${m.term}`} hint={t("practice.ar.view3d.hint")} />
      </div>
      <p className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-center">
        {/* Trang khoá công khai: đường duy nhất trên trang này mà khách chưa đăng nhập (và Googlebot) đi tiếp được. */}
        {course?.status === "published" && (
          <Link href={`/catalog/${params.slug}`} className="link">{t("catalog.courses")}: {course.title} →</Link>
        )}
        <Link href={`/learn/${params.slug}/ar`} className="link">{t("practice.ar.title")} →</Link>
      </p>
    </main>
  );
}
