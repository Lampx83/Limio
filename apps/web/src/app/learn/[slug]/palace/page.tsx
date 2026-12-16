import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { isUserEnrolled } from "@feedbackme/core-lms";
import { openPalace } from "@feedbackme/core-feedback";
import { getT } from "@/lib/i18n/server";
import { auth } from "@/lib/auth";
import EmptyState from "@/components/ui/EmptyState";
import PalaceHouse from "@/components/PalaceHouse";

export const dynamic = "force-dynamic";

/** «Nhà 3D của Rosie» — thử nghiệm trên Book 1 của khoá tiếng Anh (docs/tieu-chi/nha-3d.md). Chỉ của người đăng nhập. */
export default async function PalacePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}/palace`);
  const course = await prisma.course.findUnique({ where: { slug: params.slug }, select: { id: true, title: true, language: true } });
  if (!course || !course.language.startsWith("en")) notFound();
  if (!(await isUserEnrolled(session.user.id, course.id))) redirect(`/catalog/${params.slug}?locked=1`);
  const { rooms } = await openPalace(session.user.id, course.id);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-6">
      <Link href={`/learn/${params.slug}`} className="link inline-flex items-center gap-1 text-sm">
        ← {course.title}
      </Link>
      <h1 className="text-h1 mt-3">{t("practice.palace.title")}</h1>
      <p className="text-meta text-muted mt-2">{t("practice.palace.intro")}</p>
      <div className="mt-4">
        {rooms.length > 0 ? <PalaceHouse courseId={course.id} rooms={rooms} /> : <EmptyState title={t("practice.palace.title")} description={t("practice.palace.empty")} />}
      </div>
    </main>
  );
}
