import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { isUserEnrolled } from "@feedbackme/core-lms";
import { getT } from "@/lib/i18n/server";
import { auth } from "@/lib/auth";
import EmptyState from "@/components/ui/EmptyState";
import IdiomLens from "@/components/ar/IdiomLens";
import { lensLessons } from "@/lib/ar/lessons";
import { arTargetsOf } from "@/lib/ar/targets";
import { models3dOf, withSpin } from "@/lib/ar/models3d";
import TurntableViewer from "@/components/ar/TurntableViewer";

export const dynamic = "force-dynamic";

/** «Ống kính thành ngữ» (docs/tieu-chi/ar-sach.md): soi tranh trong sách bằng camera điện thoại. Chỉ của người đã ghi danh. */
export default async function ArPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}/ar`);
  const course = await prisma.course.findUnique({ where: { slug: params.slug }, select: { id: true, title: true } });
  const targets = arTargetsOf(params.slug);
  if (!course || targets.length === 0) notFound();
  if (!(await isUserEnrolled(session.user.id, course.id))) redirect(`/catalog/${params.slug}?locked=1`);
  const found = await prisma.lesson.findMany({
    where: { id: { in: targets.map((x) => x.lessonId) }, isHidden: false, isLocked: false, module: { courseId: course.id, isHidden: false, isLocked: false } },
    select: { id: true, title: true, contentItems: { where: { isHidden: false, type: { in: ["richtext", "vocab_list"] } }, orderBy: { orderIndex: "asc" }, select: { type: true, payload: true } } },
  });
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const models = models3dOf(params.slug);
  const lessons = lensLessons(targets, found).map((l) => ({ ...l, mind: `${base}${l.mind}`, cards: withSpin(l.cards, models, base) }));

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 lg:px-6">
      <Link href={`/learn/${params.slug}`} className="link inline-flex items-center gap-1 text-sm">
        ← {course.title}
      </Link>
      <h1 className="text-h1 mt-3">{t("practice.ar.title")}</h1>
      <p className="text-meta text-muted mt-2">{t("practice.ar.intro")}</p>
      <div className="mt-4">
        {lessons.length > 0 ? <IdiomLens courseId={course.id} lessons={lessons} /> : <EmptyState title={t("practice.ar.title")} description={t("practice.ar.empty")} />}
      </div>
      {models.length > 0 && (
        <section className="mt-8" aria-labelledby="view3d">
          <h2 id="view3d" className="text-h3">{t("practice.ar.view3d.title")}</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            {models.map((m) => (
              <figure key={m.id}>
                <TurntableViewer base={`${base}${m.base}`} frames={m.frames} ext={m.ext} label={`${t("practice.ar.view3d.label")}: ${m.term}`} hint={t("practice.ar.view3d.hint")} />
                <figcaption className="text-meta mt-2 text-center">
                  <strong>{m.term}</strong> — {m.meaning}
                  <Link href={`/3d/${params.slug}/${m.id}`} className="link ml-2 whitespace-nowrap">{t("practice.ar.view3d.own")}</Link>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
