import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { getAttemptResult, QuizError } from "@feedbackme/core-lms";
import {
  getDeliveriesForAttempt,
  getLearningPath,
  recordPathShown,
} from "@feedbackme/core-feedback";
import { LearningEventType } from "@feedbackme/shared-types";
import { auth } from "@/lib/auth";
import FeedbackRater from "@/components/FeedbackRater";
import RemediationLink from "@/components/RemediationLink";
import LearningPathList from "@/components/LearningPathList";
import MasteryBadge from "@/components/MasteryBadge";
import SafeHtml from "@/components/SafeHtml";
import AnswerBreakdown from "@/components/quiz/AnswerBreakdown";
import ConfidenceStars from "@/components/quiz/ConfidenceStars";
import { plainToRichHtml } from "@/lib/richText";
import { isSelfTestTitle, selfTestLabel } from "@/lib/selfTest";
import { sectionBreakdown } from "@/lib/selfTestPaper";
import { formatPoints, summarizeScore, xpMultiplierNote } from "@/lib/quizResultView";
import { Zap } from "lucide-react";
import { getT, getUiLang } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

interface FeedbackByQuestion {
  deliveryId: string;
  body: string;
  rating: number | null;
  remediationLessonIds: string[];
}

export default async function ResultPage(
  props: {
    params: Promise<{ slug: string; attemptId: string }>;
  }
) {
  const params = await props.params;
  const t = await getT();
  const lang = await getUiLang();
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/learn/${params.slug}/attempts/${params.attemptId}/result`);
  }
  const userId = session.user.id;

  let result;
  try {
    result = await getAttemptResult(userId, params.attemptId);
  } catch (e) {
    if (e instanceof QuizError) {
      if (
        e.code === "attempt_not_found" ||
        e.code === "attempt_belongs_to_other"
      ) {
        notFound();
      }
    }
    throw e;
  }

  const correctCount = result.items.filter((i) => i.isCorrect).length;
  const scoreSummary = summarizeScore(
    {
      scorePct: result.attempt.scorePct,
      totalPoints: result.items.reduce((s, i) => s + i.points, 0),
      correctCount,
      totalQuestions: result.items.length,
    },
    lang,
  );

  // B4 AC-2.9 — sau MỌI lần nộp (không chờ trượt 2 lần): nhãn của bài vừa làm
  // + bước tiếp theo trong lộ trình. Quiz không gắn bài thì chưa có nhãn để nói.
  const quizContext = await prisma.quiz.findUnique({
    where: { id: result.attempt.quizId },
    select: {
      title: true,
      courseId: true,
      lesson: { select: { id: true, title: true } },
    },
  });
  const pathLesson = quizContext?.lesson ?? null;
  const path =
    pathLesson && quizContext?.courseId
      ? await getLearningPath(userId, quizContext.courseId)
      : null;
  // Mini-test cuối bài: nhãn theo điểm lượt vừa làm (lib/selfTest.ts); quiz khác giữ nhãn mức nắm vững của bài.
  const selfTest = isSelfTestTitle(quizContext?.title);
  // Điểm theo phần thi (听力 / 阅读 / 书写) cho mini-test mô phỏng đề HSK.
  const sectionExtras = selfTest
    ? await prisma.quizQuestion.findMany({ where: { id: { in: result.items.map((i) => i.questionId) } }, select: { id: true, extra: true } })
    : [];
  const extraById = new Map(sectionExtras.map((q) => [q.id, q.extra]));
  const sections = selfTest ? sectionBreakdown(result.items.map((i) => ({ extra: extraById.get(i.questionId), isCorrect: i.isCorrect }))) : [];
  const pathLabel = path?.enabled && pathLesson ? (selfTest ? selfTestLabel(result.attempt.scorePct) : path.labels[pathLesson.id]) : undefined;
  const nextSteps = path?.enabled ? path.steps.slice(0, 1) : [];
  if (quizContext?.courseId && nextSteps.length > 0) {
    await recordPathShown(userId, quizContext.courseId, nextSteps, "quiz_result").catch(() => {});
  }

  const xpEvent = await prisma.learningEvent.findFirst({
    where: {
      userId,
      eventType: LearningEventType.XpAwarded,
      payload: { path: ["sourceId"], equals: params.attemptId },
    },
    orderBy: { occurredAt: "desc" },
  });
  const xpPayload = xpEvent?.payload as
    | {
        amount?: number;
        baseAmount?: number;
        adaptiveMultiplier?: number;
        avgMastery?: number | null;
      }
    | undefined;

  const resolvedEvents = await prisma.learningEvent.findMany({
    where: {
      userId,
      eventType: LearningEventType.MisconceptionResolved,
      payload: { path: ["attemptId"], equals: params.attemptId },
    },
    orderBy: { occurredAt: "asc" },
  });
  const resolvedMcIds = Array.from(
    new Set(
      resolvedEvents.flatMap((e) => {
        const p = e.payload as { misconceptionId?: string } | null;
        return p?.misconceptionId ? [p.misconceptionId] : [];
      }),
    ),
  );
  const resolvedMcs = resolvedMcIds.length
    ? await prisma.misconception.findMany({
        where: { id: { in: resolvedMcIds } },
        select: { id: true, name: true, code: true },
      })
    : [];

  const resolvedXpEvents =
    resolvedMcIds.length === 0
      ? []
      : await prisma.learningEvent.findMany({
          where: {
            userId,
            eventType: LearningEventType.XpAwarded,
            payload: { path: ["attemptId"], equals: params.attemptId },
          },
        });
  const resolvedXpTotal = resolvedXpEvents.reduce((acc, e) => {
    const p = e.payload as { reason?: string; amount?: number } | null;
    if (p?.reason === "misconception.resolved" && typeof p.amount === "number") {
      return acc + p.amount;
    }
    return acc;
  }, 0);

  // B11 — lời chào ở đầu trang, một lần cho cả lượt làm bài. Gọi tên để xưng
  // hô, không để đánh giá: feedback cấp `self` (khen/chê con người) là cấp mà
  // Hattie & Timperley cảnh báo có thể làm giảm học tập.
  const learner = await prisma.user.findUnique({
    where: { id: userId },
    select: { displayName: true },
  });
  const greetName = learner?.displayName?.trim() || null;

  // B11 — nút "hỏi thêm" dẫn về bài học chứa quiz, nơi AI tutor đang sống.
  const quizLesson = await prisma.quiz.findUnique({
    where: { id: result.attempt.quizId },
    select: { lessonId: true },
  });

  const deliveries = await getDeliveriesForAttempt(userId, params.attemptId);
  const feedbackByQuestion = new Map<string, FeedbackByQuestion>();
  for (const d of deliveries) {
    if (!d.questionId || feedbackByQuestion.has(d.questionId)) continue;
    feedbackByQuestion.set(d.questionId, {
      deliveryId: d.id,
      body: d.body,
      rating: d.rating,
      remediationLessonIds: Array.isArray(d.remediationLessonIds)
        ? (d.remediationLessonIds as unknown as string[])
        : [],
    });
  }

  const allRemediationIds = Array.from(
    new Set(
      [...feedbackByQuestion.values()].flatMap((f) => f.remediationLessonIds),
    ),
  );
  const lessonMap =
    allRemediationIds.length === 0
      ? new Map<string, { title: string; courseSlug: string }>()
      : new Map(
          (
            await prisma.lesson.findMany({
              where: { id: { in: allRemediationIds } },
              select: {
                id: true,
                title: true,
                module: { select: { course: { select: { slug: true } } } },
              },
            })
          ).map((l) => [
            l.id,
            { title: l.title, courseSlug: l.module.course.slug },
          ]),
        );

  /** Liên kết "hỏi thêm" tới trợ giảng AI của bài học chứa quiz. Dùng cho mọi câu sai, kể cả câu chưa có lời giải. */
  const askMoreHref = (prompt: string) =>
    quizLesson?.lessonId
      ? `/learn/${params.slug}/lessons/${quizLesson.lessonId}?hoi=${encodeURIComponent(
          t("practice.result.askPrompt", {
            q: prompt.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300),
          }),
        )}`
      : null;

  return (
    <main id="dau-trang" className="mx-auto max-w-6xl px-4 py-6 lg:px-6">
      <Link
        href={`/learn/${params.slug}`}
        className="link inline-flex items-center gap-1 text-sm"
      >
        {t("practice.result.back")}
      </Link>

      {/* Trang này trước đây không có tiêu đề: người mở lại từ lịch sử không biết đây là kết quả của bài nào. */}
      <p className="mt-4 text-meta">{t("practice.result.kicker")}</p>
      <h1 className="h-display text-2xl font-bold">{quizContext?.title ?? t("practice.result.fallbackTitle")}</h1>

      {/* Hero score */}
      <section
        className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-700 p-6 text-white shadow-card-hover"
      >
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/15 blur-3xl" aria-hidden />
        <div className="absolute -bottom-16 -left-12 h-56 w-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="relative">
          {greetName && (
            <p className="mt-3 text-lg font-semibold">{t("practice.result.greet", { name: greetName })}</p>
          )}
          <p className="mt-3 h-display text-5xl font-bold tabular-nums">
            {result.attempt.scorePct != null ? formatPoints(result.attempt.scorePct, lang) : "—"}
            <span className="text-3xl opacity-70">%</span>
          </p>
          <p className="mt-2 text-base font-medium">
            {t("practice.result.correctCount", { c: correctCount, n: result.items.length })}
            {scoreSummary && (
              <>
                {" · "}
                {t("practice.result.pointsOf", {
                  e: formatPoints(scoreSummary.earnedPoints, lang),
                  t: formatPoints(scoreSummary.totalPoints, lang),
                })}
              </>
            )}
          </p>
          {scoreSummary?.note && <p className="mt-1 max-w-xl text-sm">{scoreSummary.note}</p>}
          {xpPayload?.amount !== undefined && (
            <div className="mt-4 rounded-xl bg-black/25 px-3 py-2">
              <div className="inline-flex items-center gap-2">
                <Zap size={18} aria-hidden />
                <span className="font-semibold">+{xpPayload.amount} XP</span>
              </div>
              {xpMultiplierNote(xpPayload.adaptiveMultiplier, lang) && (
                <p className="mt-1 text-sm">{xpMultiplierNote(xpPayload.adaptiveMultiplier, lang)}</p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Khen / động viên và luyện lại */}
      {result.items.length > 0 && (
        correctCount === result.items.length ? (
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-success-100 bg-success-50 p-5">
            <span className="text-4xl" aria-hidden>🎉</span>
            <div>
              <p className="font-semibold text-success-700">{t("practice.result.allRightTitle")}</p>
              <p className="text-sm text-success-700/80">{t("practice.result.allRightBody")}</p>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-danger-100 bg-danger-50 p-5">
            <div className="flex items-start gap-4">
              <span className="text-4xl" aria-hidden>😢</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-danger-700">
                  {t("practice.result.someWrongTitle", {
                    n: result.items.length - correctCount,
                    list: result.items
                      .map((it, idx) => (it.isCorrect ? null : t("practice.result.someWrongItem", { n: idx + 1 })))
                      .filter(Boolean)
                      .join(", "),
                  })}
                </p>
                <p className="mt-1 text-sm text-danger-700/80">{t("practice.result.someWrongBody")}</p>
                <Link
                  href={`/learn/${params.slug}/quizzes/${result.attempt.quizId}`}
                  className="btn-primary mt-3 inline-block"
                >
                  {t("practice.result.retry")}
                </Link>
              </div>
            </div>
          </div>
        )
      )}

      {/* Misconceptions resolved */}
      {resolvedMcs.length > 0 && (
        <div className="mt-6 rounded-2xl border border-success-100 bg-success-50 p-5">
          <p className="text-sm font-semibold text-success-700">
            {t("practice.result.mcResolved", { n: resolvedMcs.length })}
            {resolvedXpTotal > 0 && (
              <span className="ml-2 text-accent-700">+{resolvedXpTotal} XP</span>
            )}
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-success-700/90">
            {resolvedMcs.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <span className="text-success-600">✓</span>
                {m.name}
              </li>
            ))}
          </ul>
          {resolvedXpTotal === 0 && resolvedMcs.length > 0 && (
            <p className="mt-3 text-xs italic text-success-700/70">
              {t("practice.result.mcNoXp")}
            </p>
          )}
        </div>
      )}

      {sections.length > 0 && (
        <section className="mt-6 rounded-2xl border border-token bg-[rgb(var(--surface))] p-5 shadow-card" data-testid="section-breakdown">
          <p className="text-meta">{t("practice.result.bySection")}</p>
          <ul className="mt-2 space-y-2">
            {sections.map((sec) => (
              <li key={sec.key} className="flex items-center justify-between text-sm">
                <span className="font-medium">{sec.label}</span>
                <span className="tabular-nums font-semibold">
                  {sec.correct} / {sec.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* B4 — lộ trình: nhãn bài vừa làm + bước tiếp theo */}
      {pathLesson && pathLabel && (
        <section className="mt-6 rounded-2xl border border-token bg-[rgb(var(--surface))] p-5 shadow-card">
          <p className="text-meta">{t("practice.result.masteryAfter")}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="break-words font-semibold">{pathLesson.title}</span>
            <MasteryBadge label={pathLabel} />
          </div>
          {selfTest && pathLabel !== "solid" && (
            <p className="mt-3 text-sm">
              {t("practice.result.selfTestReview")}{" "}
              <Link href={`/learn/${params.slug}/lessons/${pathLesson.id}`} className="link">
                {t("practice.result.selfTestReviewLink")}
              </Link>
            </p>
          )}
          {nextSteps.length > 0 ? (
            <>
              <p className="text-meta mt-4">{t("practice.result.nextStep")}</p>
              <div className="mt-2">
                <LearningPathList
                  steps={nextSteps}
                  courseSlug={params.slug}
                  surface="quiz_result"
                />
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">
              {t("practice.result.pathDone")}
            </p>
          )}
          <Link href={`/learn/${params.slug}`} className="link mt-3 inline-block text-sm">
            {t("practice.result.fullPath")}
          </Link>
        </section>
      )}

      <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-6">
      {/* Per-question results */}
      <ol className="space-y-4">
        {result.items.map((item, i) => {
          const fb = feedbackByQuestion.get(item.questionId);
          const isCorrect = item.isCorrect;
          return (
            <li
              key={item.questionId}
              id={`cau-${i + 1}`}
              className={`scroll-mt-24 overflow-hidden rounded-2xl border bg-[rgb(var(--surface))] shadow-card ${
                isCorrect ? "border-success-100" : "border-danger-100"
              }`}
            >
              <header
                className={`flex items-center justify-between gap-3 px-5 py-3 ${
                  isCorrect
                    ? "bg-success-50 text-success-700"
                    : "bg-danger-50 text-danger-700"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      isCorrect ? "bg-success-500 text-white" : "bg-danger-500 text-white"
                    }`}
                  >
                    {isCorrect ? "✓" : "✗"}
                  </span>
                  <span className="text-sm font-semibold">
                    {t("practice.result.q", { n: i + 1 })}
                    <span className="ml-1.5 font-normal opacity-90">{t("practice.result.qPoints", { p: item.points })}</span>
                  </span>
                  <span className="text-sm font-medium">{t(isCorrect ? "practice.result.praiseQ" : "practice.result.sadQ")}</span>
                </div>
                {item.confidence !== null && (
                  <span className="flex items-center gap-1.5 text-xs opacity-80">
                    {t("practice.result.confidence")}
                    <ConfidenceStars value={item.confidence} readOnly size={14} />
                  </span>
                )}
              </header>

              <div className="p-5">
                <SafeHtml
                  html={plainToRichHtml(item.prompt)}
                  className="prose prose-sm max-w-none font-medium dark:prose-invert"
                />

                {/* Bạn đã chọn gì, đáp án đúng là gì — đặt TRƯỚC phản hồi và
                    giải thích, vì cả hai đều nói về những phương án này. */}
                <AnswerBreakdown item={item} lang={lang} />

                {!isCorrect && fb && (
                  <div className="mt-4 rounded-xl bg-danger-50 p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-danger-700">
                        {t("practice.result.feedback")}
                      </p>
                      <FeedbackRater
                        deliveryId={fb.deliveryId}
                        initialRating={fb.rating}
                      />
                    </div>
                    {/* Phản hồi trích cả phương án và lời giải nên có thể chứa công thức. */}
                    <SafeHtml
                      html={plainToRichHtml(fb.body)}
                      className="mt-2 text-sm text-danger-700/90 [&_p+p]:mt-2"
                    />
                    {askMoreHref(item.prompt) && (
                      <Link
                        href={askMoreHref(item.prompt)!}
                        className="mt-3 inline-flex items-center gap-1 rounded-lg border border-danger-200 bg-[rgb(var(--surface))] px-3 py-1.5 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-50"
                      >
                        {t("practice.result.askMore")}
                      </Link>
                    )}
                    {fb.remediationLessonIds.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-danger-700">
                          {t("practice.result.reviewMaterial")}
                        </p>
                        <ul className="mt-2 space-y-1">
                          {fb.remediationLessonIds.map((lid) => {
                            const l = lessonMap.get(lid);
                            if (!l) return null;
                            return (
                              <li key={lid}>
                                {/* B9.2 — records uptake without delaying the click. */}
                                <RemediationLink
                                  deliveryId={fb.deliveryId}
                                  lessonId={lid}
                                  href={`/learn/${l.courseSlug}/lessons/${lid}`}
                                  className="inline-flex items-center gap-1 text-sm font-medium text-danger-700 underline-offset-2 hover:underline"
                                >
                                  {l.title}
                                </RemediationLink>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Câu sai mà chưa có phản hồi hay lời giải: trước đây không hiện gì, người
                    học phải tự đi tra ở chỗ khác. Nói rõ và chỉ đường tới trợ giảng. */}
                {!isCorrect && !fb && !item.explanation && (
                  <div className="mt-4 rounded-xl border border-token bg-[rgb(var(--surface-muted))] p-4">
                    <p className="text-sm text-muted">
                      {t("practice.result.noSolution")}
                    </p>
                    {askMoreHref(item.prompt) && (
                      <Link
                        href={askMoreHref(item.prompt)!}
                        className="mt-3 inline-flex items-center gap-1 rounded-lg border border-token bg-[rgb(var(--surface))] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[rgb(var(--surface-muted))]"
                      >
                        {t("practice.result.askTutor")}
                      </Link>
                    )}
                  </div>
                )}

                {/* B11 — câu sai đã có giải thích ghép sẵn trong khối phản hồi;
                    hiện lại ở đây là bắt đọc hai lần. */}
                {item.explanation && !fb && (
                  <div className="mt-4 rounded-xl border border-token bg-[rgb(var(--surface-muted))] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {t("practice.result.explanation")}
                    </p>
                    <SafeHtml
                      html={plainToRichHtml(item.explanation)}
                      className="prose prose-sm mt-1.5 max-w-none dark:prose-invert"
                    />
                    {/* Câu sai có lời giải nhưng không có phản hồi cá nhân hoá — trường hợp hay gặp nhất —
                        cũng phải có lối hỏi tiếp: đọc lời giải xong vẫn có thể chưa hiểu. */}
                    {!isCorrect && askMoreHref(item.prompt) && (
                      <Link
                        href={askMoreHref(item.prompt)!}
                        className="mt-3 inline-flex items-center gap-1 rounded-lg border border-token bg-[rgb(var(--surface))] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[rgb(var(--surface-muted))]"
                      >
                        {t("practice.result.askTutor")}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Ô chọn câu: xem lại từng câu mà không phải cuộn dài. Neo # nên không cần JavaScript. */}
      <aside className="mt-6 lg:mt-0">
        <nav
          aria-label={t("practice.result.navAria")}
          className="rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 shadow-card lg:sticky lg:top-6"
        >
          <p className="text-meta">{t("practice.result.reviewEach")}</p>
          <div className="mt-2 grid grid-cols-6 gap-1.5 lg:grid-cols-5">
            {result.items.map((item, i) => (
              <a
                key={item.questionId}
                href={`#cau-${i + 1}`}
                aria-label={t(item.isCorrect ? "practice.result.cellOk" : "practice.result.cellBad", { n: i + 1 })}
                className={`flex h-9 items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-colors ${
                  item.isCorrect
                    ? "bg-success-50 text-success-700 hover:bg-success-100"
                    : "bg-danger-50 text-danger-700 hover:bg-danger-100"
                }`}
              >
                {i + 1}
              </a>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-[11px] text-muted">
            <li className="flex items-center gap-2">
              <span className="inline-block h-3.5 w-3.5 rounded bg-success-50 ring-1 ring-success-200" /> {t("practice.result.legendOk")}
            </li>
            <li className="flex items-center gap-2">
              <span className="inline-block h-3.5 w-3.5 rounded bg-danger-50 ring-1 ring-danger-200" /> {t("practice.result.legendBad")}
            </li>
          </ul>
          <a href="#dau-trang" className="link mt-3 inline-block text-xs">
            {t("practice.result.toTop")}
          </a>
        </nav>
      </aside>
      </div>

      {/* Xem hết các câu thì đường về khoá học ở ngay dưới tay, không phải cuộn ngược lên đầu trang. */}
      <div className="mt-8 flex justify-center">
        <Link href={`/learn/${params.slug}`} className="btn-primary inline-block w-full text-center sm:w-auto" data-testid="back-to-course-bottom">
          {t("practice.result.back")}
        </Link>
      </div>
    </main>
  );
}
