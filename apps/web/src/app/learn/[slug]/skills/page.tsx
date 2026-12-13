import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getMockSkillSummary, getPracticeSkillSummary, isUserEnrolled } from "@feedbackme/core-lms";
import { getFlashcardStats, getLanguageProfile, getWritingErrorSummary } from "@feedbackme/core-feedback";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import LanguageProfileView from "@/components/LanguageProfileView";
import MockSkillBlock from "@/components/MockSkillBlock";
import PracticeSkillBlock from "@/components/PracticeSkillBlock";
import WritingErrorsBlock from "@/components/WritingErrorsBlock";

export const dynamic = "force-dynamic";

/**
 * LANG G3 — Hồ sơ 4 kỹ năng (nghe, nói, đọc, viết) của chính học viên đang đăng nhập.
 *
 * Không nhận `userId` từ URL: trang này chỉ xem của mình. Giảng viên xem hồ sơ học
 * viên qua API /api/courses/:id/language-profile?userId= (màn riêng để sau).
 */
export default async function LanguageSkillsPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}/skills`);
  const userId = session.user.id;

  const course = await prisma.course.findUnique({
    where: { slug: params.slug },
    select: { id: true, title: true },
  });
  if (!course) notFound();
  if (!(await isUserEnrolled(userId, course.id))) redirect(`/catalog/${params.slug}?locked=1`);

  const [profile, flashcards, mockSummary, practiceSummary, writingErrors] = await Promise.all([
    getLanguageProfile(userId, course.id, "learner"),
    getFlashcardStats(userId, course.id),
    // Khối "Thi thử" (G5d.6): lỗi ở đây không được làm hỏng cả hồ sơ.
    getMockSkillSummary(userId, course.id).catch(() => null),
    getPracticeSkillSummary(userId, course.id).catch(() => null),
    // Khối "Lỗi hay gặp khi viết" (G6d): chỉ từ bản góp ý đã được giảng viên duyệt.
    getWritingErrorSummary(userId, course.id).catch(() => null),
  ]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 lg:px-6">
      <Link href={`/learn/${params.slug}`} className="link inline-flex items-center gap-1 text-sm">
        ← {course.title}
      </Link>
      <h1 className="text-h1 mt-3">{t("learn.skills.title")}</h1>
      <p className="text-meta mt-1">
        {t("learn.skills.intro")}
      </p>
      <div className="mt-6">
        <LanguageProfileView slug={params.slug} profile={profile} flashcards={flashcards} />
      </div>
      {mockSummary && mockSummary.skills.length > 0 && (
        <div className="mt-6">
          <MockSkillBlock summary={mockSummary} />
        </div>
      )}
      {writingErrors && (
        <div className="mt-6">
          <WritingErrorsBlock summary={writingErrors} />
        </div>
      )}
      {practiceSummary && practiceSummary.skills.length > 0 && (
        <div className="mt-6">
          <PracticeSkillBlock summary={practiceSummary} />
        </div>
      )}
    </main>
  );
}
