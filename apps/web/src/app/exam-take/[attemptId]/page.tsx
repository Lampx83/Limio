import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@feedbackme/db";
import { filterSurveyContent, getAttemptRuntime, toPublicQuestionConfig } from "@feedbackme/core-lms";
import { requireExamSubject } from "@/lib/session";
import ExamPlayer from "@/components/ExamPlayer";
import SebBrowserPrompt from "@/components/exam/SebBrowserPrompt";
import { detectSeb, requiresSeb } from "@/lib/seb";

export const dynamic = "force-dynamic";

/**
 * A5.8 — Public exam-take page for candidate-owned attempts.
 *
 * Auth: exam_session cookie (set by /api/public/exam/claim-code, D4). The
 * cookie is scoped to (candidateId, attemptId, examId) so requireExamSubject
 * rejects mismatches automatically.
 *
 * Same data shape as /learn/.../page.tsx so ExamPlayer reuses 100% — the only
 * difference is `resultUrl` points back to /exam (Q6: re-enter code each time).
 */
export default async function ExamTakePage(
  props: {
    params: Promise<{ attemptId: string }>;
    searchParams: Promise<{ st?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const subject = await requireExamSubject(params.attemptId, {
    candidateOnly: true,
  });
  if (!subject) {
    // No valid candidate cookie. The real link arrives with /exam/[code] →
    // claim → /exam-take/<id>; standalone hits bounce to root.
    redirect("/");
  }

  const runtime = await getAttemptRuntime(subject, params.attemptId).catch(
    () => null,
  );
  if (!runtime) notFound();

  if (runtime.status !== "in_progress") {
    redirect(`/exam-take/${params.attemptId}/submitted`);
  }

  const examDetail = await prisma.exam.findUniqueOrThrow({
    where: { id: runtime.examId },
    include: {
      passages: { orderBy: { orderIndex: "asc" } },
      questions: {
        select: {
          id: true,
          type: true,
          prompt: true,
          points: true,
          passageId: true,
          config: true,
          orderInPassage: true,
          orderInExam: true,
        },
      },
    },
  });

  // Đề Khảo sát: chỉ hiện các phần thuộc lần đo của ca (docs/tieu-chi/de-thi-khao-sat.md AC4).
  const survey = examDetail.purpose === "survey";
  const sessionPhase = survey
    ? (
        await prisma.examAttempt.findUnique({
          where: { id: runtime.attemptId },
          select: { session: { select: { surveyPhase: true } } },
        })
      )?.session?.surveyPhase ?? null
    : null;
  const visible = survey
    ? filterSurveyContent(examDetail.passages, examDetail.questions, sessionPhase)
    : { passages: examDetail.passages, questions: examDetail.questions };

  // A7.8 — Strict proctoring: block non-SEB resume of an in-progress attempt.
  if (requiresSeb(examDetail.proctoringLevel)) {
    const { isSeb } = detectSeb(await headers());
    if (!isSeb) {
      const h = await headers();
      const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
      const proto = h.get("x-forwarded-proto") ?? "http";
      return (
        <SebBrowserPrompt
          examTitle={examDetail.title}
          targetUrl={`${proto}://${host}/exam-take/${params.attemptId}`}
        />
      );
    }
  }

  return (
    <ExamPlayer
      attemptId={runtime.attemptId}
      sessionToken={searchParams.st ?? runtime.sessionToken}
      startedAt={runtime.startedAt}
      durationSec={runtime.durationSec}
      serverNow={runtime.serverNow}
      exam={{
        id: examDetail.id,
        title: examDetail.title,
        showResultsAfterSubmit: examDetail.showResultsAfterSubmit,
        proctoringLevel: examDetail.proctoringLevel,
      }}
      survey={survey}
      passages={visible.passages.map((p) => ({
        id: p.id,
        title: p.title,
        contentJson: p.contentJson as unknown as TiptapDoc,
      }))}
      questions={visible.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        passageId: q.passageId,
        orderInPassage: q.orderInPassage,
        orderInExam: q.orderInExam,
        config: toPublicQuestionConfig(q.type, q.config, `${params.attemptId}:${q.id}`),
      }))}
      shuffleSnapshot={runtime.shuffleSnapshot}
      initialAnswers={runtime.answers}
      resultUrl={`/exam-take/${params.attemptId}/submitted`}
    />
  );
}

interface TiptapDoc {
  type: "doc";
  content: unknown[];
}
