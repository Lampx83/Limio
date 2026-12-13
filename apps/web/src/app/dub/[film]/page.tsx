import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { canAccessProtectedMedia, enrollInCourse } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import DubStudio from "@/components/dub/DubStudio";
import { auth } from "@/lib/auth";
import { dubFilmPath, findDubFilm } from "@/lib/dubFilms";
import { getPaymentEnabled } from "@/lib/site-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dub the film", robots: { index: false, follow: false } };

/**
 * Lồng tiếng một phim nhà Rosie. Chưa đăng nhập: về trang đăng nhập rồi quay lại đúng trang này. Đã đăng nhập mà chưa ghi danh
 * khoá miễn phí: ghi danh luôn (như sách lật, phòng nói với Rosie); khoá thu phí hoặc link mời: về trang khoá.
 */
export default async function DubPage(props: { params: Promise<{ film: string }> }) {
  const params = await props.params;
  const film = findDubFilm(params.film);
  if (!film) notFound();
  const course = await prisma.course.findUnique({ where: { slug: film.courseSlug }, select: { id: true } });
  if (!course) notFound();

  const here = dubFilmPath(film.key);
  const userId = (await auth())?.user?.id ?? null;
  if (!userId) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);
  if (!(await canAccessProtectedMedia(userId, [course.id]))) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    try {
      await enrollInCourse(userId, course.id, undefined, {
        skipPaymentCheck: !(await getPaymentEnabled()),
        baseUrl: host ? `${h.get("x-forwarded-proto") ?? "http"}://${host}` : "",
      });
    } catch (err) {
      if ((err as { code?: string })?.code !== "P2002") redirect(`/catalog/${film.courseSlug}`);
    }
    if (!(await canAccessProtectedMedia(userId, [course.id]))) redirect(`/catalog/${film.courseSlug}`);
  }

  return <DubStudio film={film} />;
}
