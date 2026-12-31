import AccessExpiryNote from "@/components/AccessExpiryNote";
import { getPaymentEnabled } from "@/lib/site-settings";
import BadgeIcon from "@/components/ui/BadgeIcon";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight, Lock, RotateCcw } from "lucide-react";
import { prisma } from "@feedbackme/db";
import {
  canEditCourse,
  getCourseProgress,
  getLearnerPlacement,
  getMyCourseTeam,
  isUserEnrolled,
  listMockExamsForLearner,
  minutesOf,
} from "@feedbackme/core-lms";
import { LANGUAGE_SKILL_LABEL, isLanguageSkill } from "@feedbackme/shared-types";
import {
  getClearedChampionsLeaderboard,
  getCourseXpProgress,
  getDailyQuestsForUser,
  getLeaderboard,
  getStreak,
  listBadgeCatalog,
  listUserBadges,
} from "@feedbackme/core-gamification";
import { getFlashcardStats, getLanguageProfile, getLearningPath, recordPathShown } from "@feedbackme/core-feedback";
import { reviewableToday } from "@/lib/flashcardSession";
import { auth } from "@/lib/auth";
import { getT, getUiLang } from "@/lib/i18n/server";
import type { UiLang } from "@/lib/i18n/core";
import { tFor } from "@/lib/i18n/tFor";
import { LessonVideoBadge, StickyMobileCTA } from "@/components/ui";
import { loadCourseLessonVideos, type LessonVideoInfo } from "@/lib/lessonVideo";
import CourseLeaderboardCard from "@/components/CourseLeaderboardCard";
import SmartBackLink from "@/components/SmartBackLink";
import {
  continueButtonText,
  describeLevelParts,
  mockStatusText,
  pickContinueLesson,
  practiceButtonLabel,
  practiceHref,
  practiceStatusText,
  reviewCardView,
  skillProgressRows,
  streakLabel,
} from "@/lib/courseHomeView";
import { courseMetaLine, modulePrefix } from "@/lib/courseLabels";
import MockExamCard from "@/components/exam/MockExamCard";
import PlacementCard from "@/components/exam/PlacementCard";
import PaymentProcessingNotice from "@/components/PaymentProcessingNotice";
import LearningPathList from "@/components/LearningPathList";
import { WeekGauge, WeekIcon } from "@/components/course/WorkshopSkin";
import { courseSkin, weekGauge } from "@/lib/courseSkin";
import { CourseBookLine, CourseFlipbookLink, CourseHeroCover } from "@/components/course/CourseHeroBook";
import CourseTeamPanel, { type CourseTeamState } from "@/components/course/CourseTeamPanel";
import CourseTools from "@/components/course/CourseTools";
import { hasDictionary } from "@/lib/courseFindData";
import LeaveCourseButton from "@/components/LeaveCourseButton";

export const dynamic = "force-dynamic";

export default async function LearnCoursePage(
  props: {
    params: Promise<{ slug: string }>;
    searchParams?: Promise<{ paid?: string; preview?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const t = await getT();
  const lang = await getUiLang();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}`);

  const course = await prisma.course.findUnique({
    where: { slug: params.slug },
    include: {
      modules: {
        orderBy: { orderIndex: "asc" },
        include: { lessons: { orderBy: { orderIndex: "asc" } } },
      },
    },
  });
  if (!course) notFound();

  // Khoá có giao diện riêng (docs/tieu-chi/giao-dien-khoa-xuong-o-to.md): đồng hồ tiến độ thay ảnh bìa trong dải đầu trang.
  const skin = courseSkin(params.slug);
  const gaugeFor = (completed: ReadonlySet<string>, lessonId: string | null, className: string) => {
    const g = skin ? weekGauge(course.modules, completed, lessonId) : null;
    return g && <WeekGauge data={g} weekLabel={t("learn.home.gaugeWeek", { n: g.week })} lessonsLabel={t("learn.home.gaugeLessons", { done: g.done, total: g.total })} className={className} />;
  };

  // Giảng viên xem thử trang khoá như học viên thấy (?preview=1): chỉ người dạy
  // khoá, không cần ghi danh, và không đụng dữ liệu học tập của ai (XP, chuỗi
  // ngày, bảng xếp hạng đều gắn với một học viên cụ thể nên bỏ hẳn).
  if (searchParams?.preview === "1" && (await canEditCourse(session.user.id, course.id))) {
    const previewVideos = await loadCourseLessonVideos(course.id);
    return (
      <main data-course-skin={skin ?? undefined} data-lesson-accent={skin ? "" : undefined} className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">
        <Link
          href={`/instructor/courses/${course.id}?tab=content`}
          className="link inline-flex items-center gap-1 text-sm"
        >
          {t("learn.home.backToEditor")}
        </Link>
        <header className="ws-hero relative mt-4 overflow-hidden rounded-2xl bg-brand-gradient p-6 text-white shadow-card-hover sm:p-8">
          <div className="absolute inset-0 bg-hero-grid opacity-20" style={{ backgroundSize: "20px 20px" }} aria-hidden />
          <div className="relative">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur">
              {courseMetaLine(course.level, course.language, lang)}
            </span>
            <h1 className="mt-3 h-display text-3xl font-bold sm:text-4xl">{course.title}</h1>
            {gaugeFor(new Set(), null, "mx-auto mt-5 max-w-[17rem] sm:mx-0")}
          </div>
        </header>
        <section className="mt-8">
          <h2 className="text-xl font-semibold">{t("learn.home.path")}</h2>
          <ModuleList
            lang={lang}
            modules={course.modules}
            slug={params.slug}
            completedSet={new Set()}
            lessonQuery="?preview=1"
            videos={previewVideos}
          />
        </section>
      </main>
    );
  }

  if (!(await isUserEnrolled(session.user.id, course.id))) {
    // Vừa quay về từ Stripe checkout — webhook checkout.session.completed
    // chạy song song với redirect, có thể chưa kịp tạo Enrollment. Đừng bounce
    // thẳng về catalog?locked=1 (trông như thanh toán thất bại) — chờ vài
    // giây và tự polling thay vì bắt học viên tự tải lại.
    if (searchParams?.paid === "1") {
      return <PaymentProcessingNotice slug={params.slug} />;
    }
    redirect(`/catalog/${params.slug}?locked=1`);
  }

  // Enrollment gate đã chạy ở trên (isUserEnrolled) nên các query dưới đây độc
  // lập với nhau — gộp Promise.all để rút ngắn thời gian loading.tsx hiển thị
  // thay vì nối đuôi 8 round-trip DB/service tuần tự.
  const [
    enrollment,
    progress,
    xp,
    streak,
    weeklyLeaderboard,
    allTimeLeaderboard,
    champions,
    dailyQuests,
    learningPath,
    catalog,
    earned,
    flashcardStats,
    mockExams,
    teamAssignmentCount,
    lessonVideos,
    dictionary,
    placement,
  ] = await Promise.all([
    prisma.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: session.user.id, courseId: course.id } },
    }),
    getCourseProgress(session.user.id, course.id),
    getCourseXpProgress(session.user.id, course.id),
    getStreak(session.user.id, course.id),
    getLeaderboard({ scope: "course", period: "weekly", courseId: course.id, viewerId: session.user.id, limit: 8 }),
    getLeaderboard({ scope: "course", period: "all_time", courseId: course.id, viewerId: session.user.id, limit: 8 }),
    getClearedChampionsLeaderboard(course.id, session.user.id),
    getDailyQuestsForUser(session.user.id),
    getLearningPath(session.user.id, course.id),
    listBadgeCatalog(),
    listUserBadges(session.user.id),
    getFlashcardStats(session.user.id, course.id),
    // Đề thi thử đã xuất bản của khoá. Lỗi ở đây không được làm hỏng cả trang khoá.
    listMockExamsForLearner(session.user.id, course.id).catch(() => []),
    // Khối "Nhóm của tôi" chỉ hiện khi khoá có bài tập nộp theo nhóm mà học viên thấy được.
    prisma.assignment.count({
      where: {
        submissionMode: "team",
        isHidden: false,
        lesson: { isHidden: false, module: { courseId: course.id, isHidden: false } },
      },
    }),
    // Bài nào có video — dấu nhỏ cạnh tên bài trong "Nội dung khoá học". Lỗi ở đây không được làm hỏng cả trang khoá.
    loadCourseLessonVideos(course.id).catch(() => new Map<string, LessonVideoInfo>()),
    // Từ điển của khoá (khoá có từ vựng). Lỗi ở đây không được làm hỏng cả trang khoá.
    hasDictionary(course.id).catch(() => false),
    // Kiểm tra đầu vào. Lỗi ở đây không được làm hỏng cả trang khoá.
    getLearnerPlacement(session.user.id, course.id).catch(() => null),
  ]);
  const myTeam: CourseTeamState | null =
    teamAssignmentCount > 0
      ? await getMyCourseTeam(session.user.id, course.id).then((mt) => ({
          settings: mt.settings,
          team: mt.team && {
            ...mt.team,
            members: mt.team.members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
          },
        }))
      : null;
  // Thẻ "Tiến độ theo kỹ năng" (cột phải): chỉ gọi hồ sơ khi đủ điều kiện hiển thị — khoá ngoại ngữ,
  // có cá nhân hoá, không phải lớp đối chứng (learningPath.enabled). Lỗi ở đây không làm hỏng trang khoá.
  const languageProfile =
    course.languageMode && learningPath.enabled
      ? await getLanguageProfile(session.user.id, course.id, "learner").catch(() => null)
      : null;
  const skillRows = languageProfile?.enabled ? skillProgressRows(languageProfile.skills, lang) : null;
  const reviewCard =
    flashcardStats.total > 0
      ? reviewCardView({
          reviewable: reviewableToday(flashcardStats),
          suggestionLessonTitle: languageProfile?.enabled ? languageProfile.suggestion?.lessonTitle : null,
        }, lang)
      : null;
  const earnedCodes = new Set(earned.map((u) => u.badge.code));
  const completedSet = new Set(
    progress.modules.flatMap((m) => m.lessons.filter((l) => l.completed).map((l) => l.id)),
  );

  const isComplete = progress.courseCompletionPct >= 100;
  // Nút "Xem chứng nhận" hiện khi đạt ngưỡng của khoá (MICRO4ASIA 90%), không nhất thiết phải học hết.
  const canViewCertificate = progress.courseCompletionPct >= course.certificateMinCompletionPct;

  // Bài để vào học tiếp — chung cho nút "Tiếp tục", dấu "Đang học/Bài tiếp theo" trong danh sách và nút
  // cuối trang trên điện thoại. Không cá nhân hoá, nên lớp đối chứng và khoá tắt cá nhân hoá cũng có
  // nút vào học (B4 AC-2.8).
  // Chưa vào bài nào mà đã có kết quả đầu vào: bắt đầu từ bài hợp trình độ, khớp với thẻ kiểm tra đầu vào.
  const placementStart = placement?.lessons.find((l) => !completedSet.has(l.id)) ?? null;
  const continuePick =
    !enrollment.lastLessonId && placementStart
      ? { ...placementStart, kind: "next" as const }
      : pickContinueLesson(
          enrollment.lastLessonId,
          progress.modules.flatMap((m) => m.lessons),
        );
  const continueLessonId = continuePick?.id;
  // Người mới chưa vào bài nào và chưa có kết quả đầu vào: nút chính mời làm bài kiểm tra, không mời vào thẳng bài 1.
  const placementHref =
    placement && !enrollment.lastLessonId && (placement.state === "todo" || placement.state === "doing")
      ? `/learn/${params.slug}/exams/${placement.examId}`
      : null;
  const placementLabel = t(placement?.state === "doing" ? "learn.placement.resume" : "learn.placement.start");
  // Gia hạn chỉ khi quyền có hạn, thanh toán bật và khoá có gói đang bán.
  const canRenew =
    enrollment.accessExpiresAt !== null &&
    (await getPaymentEnabled()) &&
    (await prisma.courseAccessPlan.count({ where: { courseId: course.id, isActive: true } })) > 0;
  const continueLabel = continuePick ? (enrollment.lastLessonId ? t("learn.home.ctaContinue") : t("learn.home.ctaStart")) : null;
  const lessonTitleById = new Map(
    course.modules.flatMap((m) => m.lessons.map((l) => [l.id, l.title] as const)),
  );
  const continueTitle = continuePick ? (lessonTitleById.get(continuePick.id) ?? continuePick.title) : null;
  const markedLessonId = continuePick?.id ?? null;
  const currentMark = continuePick?.kind ?? null;

  // B4 AC-2.13 — ghi mẫu số uptake. Đo lường không được làm hỏng trang.
  if (learningPath.steps.length > 0) {
    await recordPathShown(session.user.id, course.id, learningPath.steps, "course_home").catch(
      () => {},
    );
  }

  return (
    <main data-course-skin={skin ?? undefined} data-lesson-accent={skin ? "" : undefined} className="mx-auto max-w-6xl px-4 py-6 lg:px-6 pb-28 lg:pb-10">
      {/* Breadcrumb */}
      <SmartBackLink fallbackHref="/me/dashboard" />

      {/* Hero header */}
      <header className="ws-hero relative mt-4 overflow-hidden rounded-2xl bg-brand-gradient p-4 text-white shadow-card-hover sm:p-8">
        <div className="absolute inset-0 bg-hero-grid opacity-20" style={{ backgroundSize: "20px 20px" }} aria-hidden />
        {/* Ảnh bìa (nếu có) ở cột phải, từ lg (1024 px) trở lên: dưới đó hai ô tiến độ/XP cần cả bề ngang, thêm cột ảnh làm chúng bị ép hẹp. Phần bên trái giữ nguyên như trước. */}
        <div className="relative lg:flex lg:items-center lg:gap-8">
        <div className="relative min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur">
                {courseMetaLine(course.level, course.language, lang)}
              </span>
              <h1 className="mt-2 h-display text-2xl font-bold sm:mt-3 sm:text-4xl">
                {course.title}
              </h1>
              <CourseBookLine publisher={course.publisher} authors={course.authors} edition={course.edition} />
            </div>
            {streak.currentStreak > 0 && (
              <div
                className="flex items-center gap-2 rounded-xl bg-accent-500/95 px-3 py-1.5 text-sm sm:py-2 font-semibold shadow-sm"
                title={t("learn.home.streakTitle", {
                  n: streak.longestStreak,
                  freeze: streak.freezeAvailable ? t("learn.home.freezeReady") : t("learn.home.freezeResting"),
                })}
              >
                <span aria-hidden className="text-lg leading-none">🔥</span>
                <span>
                  {streakLabel(streak.currentStreak, lang)}
                  {streak.isActiveToday && (
                    <span className="ml-1 text-xs opacity-80">{t("learn.home.todayDone")}</span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Progress + XP */}
          <div className="mt-4 grid gap-2 sm:mt-6 sm:grid-cols-2 sm:gap-3">
            <ProgressTile
              label={t("learn.home.tileProgress")}
              value={`${progress.courseCompletionPct}%`}
              pct={progress.courseCompletionPct}
              barClass="bg-white"
              tone="white"
            />
            <ProgressTile
              label={t("learn.home.tilePoints")}
              value={`${xp.xp} XP`}
              hint={(() => {
                const { head, more } = describeLevelParts({
                  level: xp.level,
                  levelName: xp.levelName,
                  xpToNext: xp.xpToNext,
                  isMaxLevel: xp.isMaxLevel,
                }, lang);
                // Màn hẹp (< sm) chỉ giữ "Cấp n · Tên cấp"; câu "Cần thêm … XP" hiện từ sm.
                return more ? (
                  <>
                    {head}
                    <span className="hidden sm:inline">. {more}</span>
                  </>
                ) : (
                  head
                );
              })()}
              pct={xp.levelProgressPct}
              barClass="bg-accent-300"
              tone="white"
              action={
                <Link
                  href="/xp-guide"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium text-white backdrop-blur transition-colors hover:bg-white/30"
                >
                  {t("learn.home.xpGuide")}
                </Link>
              }
            />
          </div>

          {/* Hạn truy cập (docs/tieu-chi/trang-thanh-toan.md, AC5): luôn thấy; nút Gia hạn khi có gói đang bán. */}
          {enrollment.accessExpiresAt && (
            <div className="mt-4">
              <AccessExpiryNote expiresAt={enrollment.accessExpiresAt} lang={lang} onDark renewHref={canRenew ? `/checkout/${params.slug}` : undefined} />
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
            {(placementHref || continueLessonId) && (
              <Link
                href={placementHref ?? `/learn/${params.slug}/lessons/${continueLessonId}`}
                // Dưới lg thanh CTA ở đáy đã có đúng nút này (kèm tên bài).
                className="hidden items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-sm transition-all hover:scale-[1.02] lg:inline-flex"
              >
                {placementHref ? placementLabel : continueButtonText(enrollment.lastLessonId ? "continue" : "start", continueTitle, lang)}
              </Link>
            )}
            <CourseFlipbookLink courseSlug={params.slug} label={t("course.readBook")} />
            {canViewCertificate && (
              <Link
                href={`/learn/${params.slug}/certificate`}
                className="inline-flex items-center gap-2 rounded-lg border-2 border-accent-300 bg-accent-400/20 px-4 py-2 text-sm font-semibold backdrop-blur transition-all hover:bg-accent-400/30"
              >
                {t("learn.home.viewCertificate")}
              </Link>
            )}
          </div>
        </div>
        {gaugeFor(completedSet, continuePick?.id ?? null, "mx-auto mt-5 max-w-[15rem] shrink-0 lg:mx-0 lg:mt-0 lg:w-72 lg:max-w-none") ?? <CourseHeroCover url={course.coverUrl} />}
        </div>
      </header>

      {/* Công cụ học: dưới lg cột phải rơi xuống cuối trang nên khối này đứng trước nội dung; từ lg nằm trong cột phải. */}
      <CourseTools courseId={course.id} slug={params.slug} dictionary={dictionary} review={reviewCard?.headline ?? null} className="mt-8 lg:hidden" />

      {/* Content grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-8">
          {placement && <PlacementCard slug={params.slug} placement={placement} completed={completedSet} lang={lang} />}

          {/* B4 — lộ trình cá nhân hoá */}
          {learningPath.steps.length > 0 && (
            <section>
              <h2 className="text-h3">{t("learn.home.yourPath")}</h2>
              <p className="text-meta mt-1">
                {t("learn.home.yourPathHint")}
              </p>
              <div className="mt-3">
                <LearningPathList
                  steps={learningPath.steps}
                  courseSlug={params.slug}
                  surface="course_home"
                />
              </div>
            </section>
          )}

          {/* Modules */}
          <section>
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-semibold">{t("learn.home.content")}</h2>
              <span className="text-xs text-faint">
                {/* Số của getCourseProgress: chỉ bài học viên thấy, bỏ cả bài nằm trong chương ẩn. */}
                {progress.completedLessons}/{progress.totalLessons}{" "}
                {t("learn.home.lessonsCompleted")}
              </span>
            </div>
            <ModuleList
              modules={course.modules}
              slug={params.slug}
              completedSet={completedSet}
              videos={lessonVideos}
              collapsible
              fitLessonIds={new Set(placement?.lessons.map((l) => l.id))}
              lang={lang}
              markLessonId={markedLessonId}
              markKind={currentMark}
            />
          </section>

          {/* LANG G5c — khối "Thi thử" (trước là "Luyện thi"): đề thi thử đã xuất bản của khoá. Trước đây học viên không có
              đường nào vào đề thi từ trang khoá (chỉ qua link giảng viên gửi). */}
          {mockExams.length > 0 && (
            <section id="luyen-thi" aria-labelledby="mock-exams-title">
              <h2 id="mock-exams-title" className="text-h3">{t("learn.home.mockExams")}</h2>
              <div className="mt-3 grid gap-3">
                {mockExams.map((e) => (
                  <MockExamCard key={e.examId} slug={params.slug} exam={e} lang={lang} />
                ))}
              </div>
            </section>
          )}

          {/* Nộp bài theo nhóm — docs/group-submission-AC.md A7. Đặt sau danh sách bài học để học viên
              vào khoá là thấy bài học trước; thẻ bài tập nhóm vẫn nhảy tới đây qua COURSE_TEAM_ANCHOR. */}
          {myTeam && (
            <CourseTeamPanel courseId={course.id} currentUserId={session.user.id} initial={myTeam} />
          )}

          {isComplete && (
            <div className="rounded-2xl border border-success-100 bg-success-50 p-5 text-center">
              <p className="text-2xl"></p>
              <p className="mt-1 font-semibold text-success-700">
                {t("learn.home.courseDone")}
              </p>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-5">
          {/* Thẻ theo Figma "Limio Language" — docs/tieu-chi/trang-khoa-hoc-cot-phai-theo-figma.md */}
          {skillRows && (
            <Link
              href={`/learn/${params.slug}/skills`}
              className="card block transition-colors hover:bg-brand-soft"
              aria-label={t("learn.home.skillsAria")}
            >
              <h2 className="text-base font-semibold">{t("learn.home.skillsTitle")}</h2>
              <ul className="mt-4 space-y-3">
                {skillRows.map((r) => (
                  <li key={r.skill}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span>{r.label}</span>
                      <span className="text-faint">{r.pct === null ? "—" : `${r.pct}%`}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-[rgb(var(--surface-muted))]">
                      <div
                        className="h-1.5 rounded-full bg-success-500"
                        style={{ width: `${r.pct ?? 0}%` }}
                        role="presentation"
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="text-caption mt-3 text-faint">{t("learn.home.skillsBasis")}</p>
              <p className="mt-1 text-sm font-medium text-brand-600">{t("learn.home.skillsProfile")}</p>
            </Link>
          )}
          <CourseTools courseId={course.id} slug={params.slug} dictionary={dictionary} review={null} className="card hidden lg:block" />
          {reviewCard && (
            // Dưới lg thẻ lật đã nằm trong khối công cụ ở đầu trang.
            <section className="rounded-2xl border border-success-100 bg-success-50 p-5 max-lg:hidden">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <RotateCcw className="h-5 w-5 text-success-700" aria-hidden />
                {t("learn.home.reviewTitle")}
              </h2>
              <p className="mt-3 text-sm text-muted">{reviewCard.headline}</p>
              {reviewCard.fromLine && <p className="text-sm text-muted">{reviewCard.fromLine}</p>}
              <Link
                href={`/learn/${params.slug}/flashcards`}
                className="mt-4 inline-flex rounded-lg border border-token bg-[rgb(var(--surface))] px-4 py-2 text-sm font-medium transition-colors hover:bg-brand-soft"
              >
                {reviewCard.buttonLabel}
              </Link>
            </section>
          )}
          {mockExams.length > 0 && (
            <section className="card">
              <h2 className="text-base font-semibold">{t("learn.rail.readyToApply")}</h2>
              <a href="#luyen-thi" className="link mt-2 inline-flex items-center gap-1 text-sm font-medium">
                {t("learn.home.mockExams")} <span aria-hidden>↗</span>
              </a>
            </section>
          )}
          {/* Daily quests */}
          {dailyQuests.length > 0 && (
            <section className="card">
              <h2 className="text-base font-semibold">{t("learn.home.quests")}</h2>
              <ul className="mt-4 space-y-3">
                {dailyQuests.map((q) => {
                  const pct = Math.min(100, Math.round((q.count / q.target) * 100));
                  return (
                    <li
                      key={q.id}
                      title={q.description}
                      className={`rounded-lg border p-3 ${
                        q.completed
                          ? "border-success-100 bg-success-50"
                          : "border-token"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-medium leading-tight">
                          {q.emoji} {q.name}
                        </p>
                        <span className="chip-accent shrink-0">+{q.rewardXp} XP</span>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-[rgb(var(--surface-muted))]">
                        <div
                          className={`h-1.5 rounded-full transition-all ${
                            q.completed
                              ? "bg-success-500"
                              : "bg-gradient-to-r from-brand-500 to-brand-700"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-faint">
                        {q.completed ? t("learn.home.questDone") : `${q.count} / ${q.target}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Leaderboard */}
          <CourseLeaderboardCard
            showGuideLink={false}
            courseId={course.id}
            weekly={weeklyLeaderboard}
            allTime={allTimeLeaderboard}
          />

          {/* Champions */}
          {champions.entries.length > 0 && (
            <section className="card">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold">Champions</h2>
                <span className="text-xs text-faint">
                  {t("learn.home.championsDays", { n: champions.lookbackDays })}
                </span>
              </div>
              <p className="mt-1 text-xs text-faint">{t("learn.home.championsSub")}</p>
              <ol className="mt-3 space-y-1">
                {champions.entries.map((e) => (
                  <li
                    key={e.userId}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${
                      e.isYou
                        ? "bg-success-50 font-semibold text-success-700"
                        : ""
                    }`}
                  >
                    <span className="w-6 shrink-0 text-right tabular-nums text-faint">
                      {e.rank === 1
                        ? ""
                        : e.rank === 2
                          ? ""
                          : e.rank === 3
                            ? ""
                            : `#${e.rank}`}
                    </span>
                    <span className="flex-1 truncate">{e.displayName}</span>
                    <span className="text-xs font-medium tabular-nums text-success-600">
                      {e.resolvedCount}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Badges */}
          <section className="card">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold">{t("learn.home.badges")}</h2>
              <span className="text-xs text-faint">
                {earnedCodes.size}/{catalog.length}
              </span>
            </div>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {catalog.map((b) => {
                const isEarned = earnedCodes.has(b.code);
                return (
                  <li
                    key={b.code}
                    title={b.description}
                    className={`rounded-lg border p-2 text-center transition ${
                      isEarned
                        ? "border-accent-200 bg-accent-50"
                        : "border-token bg-[rgb(var(--surface-muted))]"
                    }`}
                  >
                    {isEarned ? (
                      <BadgeIcon code={b.code} className="mx-auto h-14 w-14" />
                    ) : (
                      <Lock className="mx-auto h-4 w-4 text-faint" aria-hidden />
                    )}
                    <div className="mt-0.5 text-[10px] font-medium leading-tight">
                      {b.name}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Rời khoá: đặt ở cuối cột phải, chỉ hiện khi đang ghi danh (active) */}
          {enrollment.status === "active" && (
            <LeaveCourseButton courseSlug={params.slug} />
          )}
        </aside>
      </div>

      {(placementHref || (continueLessonId && continueLabel)) && (
        <StickyMobileCTA
          label={t("reader.mainActions")}
          primary={placementHref ? t("learn.placement.title") : continueLabel!}
          secondary={placementHref ? placementLabel : continueTitle ?? t("learn.home.ctaSecondary", { pct: progress.courseCompletionPct, xp: xp.xp })}
          action={
            <Link
              href={placementHref ?? `/learn/${params.slug}/lessons/${continueLessonId}`}
              className="btn-primary"
            >
              {t("learn.home.ctaGo")}
            </Link>
          }
        />
      )}
    </main>
  );
}

type ModuleForList = {
  id: string;
  title: string;
  isHidden: boolean;
  isLocked: boolean;
  lessons: Array<{ id: string; title: string; isHidden: boolean; isLocked: boolean }>;
};

/**
 * Danh sách module + bài của khoá — dùng chung cho trang học viên thật và bản
 * xem trước của giảng viên (`preview=1`, `lessonQuery` để các bài mở tiếp ở chế
 * độ xem trước).
 */
function ModuleList({
  modules,
  slug,
  completedSet,
  lessonQuery = "",
  collapsible = false,
  markLessonId = null,
  markKind = null,
  videos,
  fitLessonIds,
  lang,
}: {
  lang?: UiLang;
  modules: ModuleForList[];
  slug: string;
  completedSet: Set<string>;
  lessonQuery?: string;
  /** Thu gọn từng module; chỉ mở module chứa bài đang học (hoặc module đầu). Bản xem trước giữ mở hết. */
  collapsible?: boolean;
  markLessonId?: string | null;
  markKind?: "current" | "next" | null;
  /** Bài → video (đã lọc khối ẩn). Bài không có trong map thì không có video. */
  videos?: ReadonlyMap<string, LessonVideoInfo>;
  /** Bài hợp trình độ theo kết quả kiểm tra đầu vào. */
  fitLessonIds?: ReadonlySet<string>;
}) {
  const t = tFor(lang);
  const videoBadge = (lessonId: string) => {
    const v = videos?.get(lessonId);
    if (!v) return null;
    const mins = minutesOf(v.durationSec);
    return <LessonVideoBadge label={t("learn.video.has")} duration={mins ? t("learn.minutes", { n: mins }) : null} />;
  };
  const visibleModules = modules.filter((m) => !m.isHidden);
  const openModuleId =
    visibleModules.find((m) => markLessonId && m.lessons.some((l) => l.id === markLessonId))?.id ??
    visibleModules[0]?.id ??
    null;
  return (
    <ol className="mt-4 space-y-4">
              {visibleModules
                .map((m, mi) => {
                  const prefix = modulePrefix(m.title, mi);
                  const visibleLessons = m.lessons.filter((l) => !l.isHidden);
                  const done = visibleLessons.filter((l) =>
                    completedSet.has(l.id)
                  ).length;

                  const pct =
                    visibleLessons.length > 0
                      ? Math.round((done / visibleLessons.length) * 100)
                      : 0;
                  return (
                    <li key={m.id} className="card max-sm:p-4">
                    <details open={!collapsible || m.id === openModuleId} className="group">
                    <summary className="cursor-pointer list-none border-token group-open:border-b group-open:pb-3 [&::-webkit-details-marker]:hidden">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="flex min-w-0 gap-1 font-semibold">
                          <ChevronRight
                            aria-hidden
                            className="mt-1 h-4 w-4 shrink-0 text-faint transition-transform group-open:rotate-90"
                          />
                          {courseSkin(slug) && <WeekIcon title={m.title} className="mr-1.5 -mt-0.5 h-7 w-7" />}
                          <span className="min-w-0">
                            {prefix && <span className="mr-2 text-faint">{prefix}</span>}
                            {m.title}
                          </span>
                        </h3>
                        <span className="shrink-0 whitespace-nowrap text-xs text-faint tabular-nums">
                          {done}/{visibleLessons.length} ·{" "}
                          <span className={pct === 100 ? "text-success-600 font-semibold" : ""}>
                            {pct}%
                          </span>
                        </span>
                      </div>
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct === 100
                              ? "bg-success-500"
                              : "bg-gradient-to-r from-brand-500 to-brand-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </summary>
                    <ol className="mt-3 space-y-0.5 sm:space-y-1.5">
                      {m.lessons.map((l, li) => {
                        if (l.isHidden) return null;

                        const completed = completedSet.has(l.id);
                        const locked = m.isLocked || l.isLocked;
                        const isMarked = !!markKind && l.id === markLessonId && !completed && !locked;

                        // B14 — khoá thì vẫn thấy tên bài (để biết lộ trình còn
                        // gì) nhưng không phải liên kết: bấm vào rồi mới bị chặn
                        // chỉ làm người học tưởng mình bấm hỏng.
                        if (locked) {
                          return (
                            <li key={l.id}>
                              <div
                                className="flex cursor-not-allowed items-center gap-3 rounded-lg px-2 py-2.5 text-faint sm:py-1.5"
                                title={t("learn.toc.lockedTitle")}
                              >
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--surface-muted))]">
                                  <Lock className="h-3 w-3" aria-hidden />
                                </span>
                                <span className="flex flex-1 items-center gap-2 text-sm">
                                  {l.title}
                                  {videoBadge(l.id)}
                                </span>
                                <span className="text-[10px] uppercase tracking-wide">
                                  {t("learn.toc.locked")}
                                </span>
                              </div>
                            </li>
                          );
                        }

                        return (
                          <li key={l.id}>
                            <Link
                              href={`/learn/${slug}/lessons/${l.id}${lessonQuery}`}
                              className={`group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors sm:py-1.5 hover:bg-[rgb(var(--surface-muted))] ${
                                isMarked ? "bg-brand-soft ring-1 ring-brand-300" : ""
                              }`}
                              prefetch={false}
                            >
                              <span
                                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                  completed
                                    ? "bg-success-500 text-white"
                                    : "bg-[rgb(var(--surface-muted))] text-muted"
                                }`}
                              >
                                {completed ? "✓" : li + 1}
                              </span>
                              <span className="flex min-w-0 flex-1 items-center gap-2">
                                <span
                                  className={`text-sm transition-colors group-hover:text-brand-600 ${
                                    completed ? "text-muted line-through" : ""
                                  }`}
                                >
                                  {l.title}
                                </span>
                                {videoBadge(l.id)}
                              </span>
                              {fitLessonIds?.has(l.id) && !completed && (
                                <span className="shrink-0 text-xs text-success-700">{t("learn.placement.fits")}</span>
                              )}
                              {isMarked && (
                                <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                                  {markKind === "current" ? t("learn.home.markCurrent") : t("learn.home.markNext")}
                                </span>
                              )}
                              <span className="hidden text-xs text-faint opacity-0 transition-opacity group-hover:opacity-100 sm:inline">
                                →
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ol>
                    </details>
                  </li>
                );
              })}
            </ol>
  );
}

function ProgressTile({
  label,
  value,
  hint,
  pct,
  barClass,
  tone,
  action,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  pct: number;
  barClass: string;
  tone: "white";
  action?: React.ReactNode;
}) {
  void tone;
  return (
    <div className="ws-bar rounded-xl bg-white/15 p-3 backdrop-blur">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
          {label}
        </p>
        <p className="text-sm font-bold tabular-nums">{value}</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25">
        <div
          className={`h-2 rounded-full transition-all ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {(hint || action) && (
        <div className="mt-1 flex items-center justify-between gap-2">
          {hint && <p className="text-xs opacity-75">{hint}</p>}
          {action}
        </div>
      )}
    </div>
  );
}
