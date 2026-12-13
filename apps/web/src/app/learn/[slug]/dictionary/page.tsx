import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { canEditCourse, isUserEnrolled } from "@feedbackme/core-lms";
import CourseDictionary from "@/components/course/CourseDictionary";
import { auth } from "@/lib/auth";
import { courseHeadings, hasDictionary } from "@/lib/courseFindData";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

/** Từ điển của khoá có từ vựng (người học đã ghi danh hoặc người sửa khoá). */
export default async function DictionaryPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}/dictionary`);
  const course = await prisma.course.findUnique({ where: { slug: params.slug }, select: { id: true, title: true } });
  if (!course || !(await hasDictionary(course.id))) notFound();
  if (!(await isUserEnrolled(session.user.id, course.id)) && !(await canEditCourse(session.user.id, course.id))) {
    redirect(`/catalog/${params.slug}?locked=1`);
  }
  const entries = await courseHeadings(course.id);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-6">
      <Link href={`/learn/${params.slug}`} className="link inline-flex items-center gap-1 text-sm">
        ← {course.title}
      </Link>
      <h1 className="text-h1 mt-3">{t("learn.dict.title")}</h1>
      <p className="mt-1 text-sm text-muted">{t("learn.dict.intro", { n: entries.filter((e) => e.meaning).length || entries.length })}</p>
      <div className="mt-4">
        <CourseDictionary slug={params.slug} entries={entries} />
      </div>
    </main>
  );
}
