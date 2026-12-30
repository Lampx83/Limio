import { formatScore } from "@/lib/formatScore";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCourseProgress, getExamAttemptResult, getExamAttemptReview, getLearnerPlacement, getMockAttemptResult } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import AnswerReview from "@/components/exam/AnswerReview";
import MockSectionResults from "@/components/exam/MockSectionResults";
import PlacementCard from "@/components/exam/PlacementCard";
import { getUiLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function ExamResultPage(
  props: {
    params: Promise<{ slug: string; examId: string; attemptId: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/learn/${params.slug}/exams/${params.examId}/${params.attemptId}/result`,
    );
  }
  const result = await getExamAttemptResult(session.user.id, params.attemptId).catch(() => null);
  if (!result || result.examId !== params.examId) notFound();

  const review = result.showDetails
    ? await getExamAttemptReview(
        { kind: "user", userId: session.user.id },
        params.attemptId,
      ).catch(() => null)
    : null;

  // LANG G5d — đề thi thử: kết quả theo phần (null nếu đề thường).
  const sectionResult = await getMockAttemptResult(session.user.id, params.attemptId).catch(() => null);

  // Kiểm tra đầu vào: hiện trình độ và bài nên học thay cho điểm phần trăm và nút "Thi lại".
  const placementOf = await prisma.coursePlacement.findUnique({ where: { examId: params.examId }, select: { courseId: true } });
  const placement = placementOf && (await getLearnerPlacement(session.user.id, placementOf.courseId));
  if (placement && placement.attemptId === params.attemptId) {
    const progress = await getCourseProgress(session.user.id, placementOf.courseId);
    const completed = new Set(progress.modules.flatMap((m) => m.lessons.filter((l) => l.completed).map((l) => l.id)));
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 lg:px-6">
        <PlacementCard slug={params.slug} placement={placement} completed={completed} lang={await getUiLang()} heading="h1" />
        {placement.state === "done" && sectionResult && sectionResult.sections.length > 1 && <MockSectionResults result={sectionResult} />}
        <Link href={`/learn/${params.slug}`} className="link mt-6 inline-block text-sm">
          ← Về khoá học
        </Link>
      </main>
    );
  }

  const pending = result.status !== "graded";
  const pct = result.scorePct ?? null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <h1 className="mb-2 text-2xl font-semibold">{result.examTitle}</h1>
      <p className="mb-6 text-sm text-faint">
        Trạng thái:{" "}
        <span className="font-mono">{translateStatus(result.status)}</span>
      </p>

      {pending ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm">
          Bài thi đang chờ chấm. Bạn sẽ thấy điểm sau khi giảng viên hoàn tất phần
          chấm tay.
        </div>
      ) : (
        <div className="rounded border border-default bg-white p-6 text-center">
          <div className="text-5xl font-bold tabular-nums">
            {pct !== null ? `${pct.toFixed(1)}%` : "—"}
          </div>
          <div className="mt-2 text-sm text-faint">
            {result.score === null ? "—" : formatScore(result.score)} / {formatScore(result.totalPoints)} điểm
          </div>
          {result.weightsNote && (
            <div className="mt-1 text-xs text-faint">Điểm % tính theo trọng số: {result.weightsNote}</div>
          )}
        </div>
      )}

      {sectionResult && <MockSectionResults result={sectionResult} />}

      {review && <AnswerReview questions={review.questions} />}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        {sectionResult && !placementOf && (
          <Link
            href={`/learn/${params.slug}/exams/${params.examId}?retake=1`}
            className="rounded bg-blue-600 px-4 py-1.5 text-sm font-medium text-white"
          >
            Thi lại
          </Link>
        )}
        <Link
          href={`/learn/${params.slug}`}
          className="text-sm text-blue-600 underline"
        >
          ← Về khóa học
        </Link>
      </div>
    </main>
  );
}

function translateStatus(s: string): string {
  switch (s) {
    case "submitted":
      return "Đã nộp (chờ chấm)";
    case "auto_submitted":
      return "Tự động nộp do hết giờ";
    case "graded":
      return "Đã chấm";
    case "flagged":
      return "Đang xem xét";
    default:
      return s;
  }
}
