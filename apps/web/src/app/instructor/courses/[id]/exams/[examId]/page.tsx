import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { assertCanEditExam, checkUsageQuota, CourseAuthzError, getOralSessionInfo } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import ExamMetaForm from "../ExamMetaForm";
import PublishBar from "./PublishBar";
import OralSessionControl from "./OralSessionControl";
import DeleteOralExamButton from "@/components/exam/DeleteOralExamButton";
import ContentManager from "./ContentManager";
import SectionsPanel from "./SectionsPanel";
import MockExamPanel from "./MockExamPanel";
import OralMaterialsPanel from "./OralMaterialsPanel";
import ExamTabs, { parseExamTab } from "./ExamTabs";
import CreatedBanner from "./CreatedBanner";
import PlanLimitNotice from "@/components/ui/PlanLimitNotice";
import { ORAL_OWNER_NO_TOKENS_TEACHER_TEXT } from "@/lib/planLimit";
import { oralOwnerHasTokenBudget } from "@/lib/oralOwnerTokenBudget";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  draft: "Nháp",
  published: "Đã publish",
  archived: "Lưu trữ",
};
const STATUS_TONE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  published: "bg-lime-100 text-lime-800 dark:bg-lime-900/40 dark:text-lime-200",
  archived: "bg-amber-100 text-amber-800",
};

function toLocalInput(d: Date): string {
  const tz = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 16);
}

export default async function EditExamPage(
  props: {
    params: Promise<{ id: string; examId: string }>;
    searchParams: Promise<{ tab?: string; created?: string; fallback?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const requestedTab = parseExamTab(searchParams?.tab);
  const justCreated = searchParams?.created === "1";
  const fallbackUsed = searchParams?.fallback === "1";
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/instructor/courses/${params.id}/exams/${params.examId}`,
    );
  }
  const exam = await prisma.exam.findUnique({
    where: { id: params.examId },
    include: {
      course: { select: { id: true, title: true } },
      _count: {
        select: {
          passages: true,
          questions: true,
          attempts: true,
          oralMaterials: true,
        },
      },
      passages: {
        orderBy: { orderIndex: "asc" },
        include: { skillTags: { include: { skill: true } } },
      },
      questions: {
        orderBy: [{ orderInExam: "asc" }],
        include: {
          skillTags: { include: { skill: true } },
          // Join về BankQuestion để hiển thị mã gốc (vd KNM-0042) khi câu hỏi
          // copy/import từ ngân hàng. 1:1 unique FK → cost negligible.
          fromBank: {
            select: { bankQuestion: { select: { code: true } } },
          },
          // Phần (ExamSection) câu hỏi này thuộc về, nếu đề đã chia nhiều
          // phần — ContentManager dùng để nhóm hiển thị theo khung.
          sectionItem: { select: { sectionId: true } },
        },
      },
    },
  });
  if (!exam) notFound();
  // "none" khi đề không gắn khoá học — chặn URL đoán mò (courseId thật mà đi
  // sai segment, hoặc ngược lại).
  if ((exam.courseId ?? "none") !== params.id) notFound();
  try {
    await assertCanEditExam(session.user.id, exam);
  } catch (e) {
    if (e instanceof CourseAuthzError) redirect("/instructor/courses");
    throw e;
  }
  const courseSegment = exam.courseId ?? "none";

  const oralSession =
    exam.kind === "oral"
      ? await getOralSessionInfo(exam.id)
      : { open: false, joinCode: null, durationOverrideMin: null };

  // Hạn mức lượt vấn đáp AI tháng này của chủ chi phí (chỉ đọc, không ghi sự kiện).
  let oralQuota: Awaited<ReturnType<typeof checkUsageQuota>> | null = null;
  let oralOwnerOutOfTokens = false;
  if (exam.kind === "oral") {
    const costOwner =
      exam.createdById ??
      (exam.courseId
        ? (
            await prisma.courseInstructor.findFirst({
              where: { courseId: exam.courseId, role: "owner" },
              orderBy: { createdAt: "asc" },
              select: { userId: true },
            })
          )?.userId
        : null);
    if (costOwner) {
      oralQuota = await checkUsageQuota({ userId: costOwner }, "ai_oral.monthly_attempts", { increment: 1 });
      // Token của lượt vấn đáp trừ vào ví chủ chi phí; hết ví thì học viên không bắt đầu được lượt mới.
      oralOwnerOutOfTokens = !(await oralOwnerHasTokenBudget(costOwner));
    }
  }

  const hasContent =
    exam.kind === "oral"
      ? exam._count.oralMaterials > 0
      : exam._count.passages > 0 || exam._count.questions > 0;

  // A6.1 — exam.kind bất biến sau khi tạo: mỗi đề chỉ dùng MỘT trong hai tab
  // content/materials. Tab không hợp lệ với kind hiện tại (vd link cũ còn
  // ?tab=content trên một đề đã là oral) rơi về tab tương ứng, không lỗi.
  // "organize" chỉ tồn tại cho oral — thi viết rơi về overview thay vì lỗi.
  const activeTab =
    exam.kind === "oral" && requestedTab === "content"
      ? "materials"
      : exam.kind === "written" && requestedTab === "materials"
        ? "content"
        : exam.kind === "written" && requestedTab === "organize"
          ? "overview"
          : requestedTab;

  const attemptCount = exam._count.attempts;
  const hasAttempts = attemptCount > 0;
  const isPublished = exam.status === "published";
  // After publish + first attempt: title/description/closeAt are still editable
  // server-side (per A7.1.3). Everything else freezes.
  const lockedFields =
    isPublished && hasAttempts
      ? ([
          "durationMin",
          "openAt",
          "attemptPolicy",
          "maxAttempts",
          "gradingMode",
          "proctoringLevel",
          "shuffleQuestions",
          "shuffleOptions",
          "showResultsAfterSubmit",
          "oralWarmup",
          "oralFeedbackMode",
          "oralClosingSummary",
          "answerMode",
          "language",
        ] as const)
      : [];

  return (
    <main>
      <Link
        href={exam.courseId ? `/instructor/courses/${exam.courseId}/exams` : exam.kind === "oral" ? "/instructor/oral-exams" : "/instructor/exams"}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← Bài thi
      </Link>

      {justCreated && (
        <div className="mt-4">
          <CreatedBanner fallback={fallbackUsed} hasContent={hasContent} kind={exam.kind} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{exam.title}</h1>
            <span
              className={`rounded px-2 py-0.5 text-xs ${STATUS_TONE[exam.status] ?? "bg-slate-100"}`}
            >
              {STATUS_LABEL[exam.status] ?? exam.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-faint">
            {exam.kind === "oral" ? (
              <>{exam._count.oralMaterials} tài liệu</>
            ) : (
              <>
                {exam._count.passages} {exam.purpose === "survey" ? "phần" : "đoạn"} · {exam._count.questions} câu hỏi
              </>
            )}{" "}
            · {attemptCount} {exam.purpose === "survey" ? "phiếu đã làm" : "lượt thi"}
          </p>
        </div>

        <div className="flex items-start gap-2">
          {exam.kind === "oral" && (
            <Link
              href={`/instructor/courses/${courseSegment}/exams/${exam.id}/preview`}
              className="btn btn-secondary btn-sm"
              prefetch={false}
            >
              Thử vấn đáp
            </Link>
          )}
          {exam.kind === "written" && (
            // Bản thử không tạo lượt thi — xem thi-thu/page.tsx.
            <Link
              href={`/instructor/courses/${courseSegment}/exams/${exam.id}/thi-thu`}
              className="btn btn-secondary btn-sm"
              prefetch={false}
            >
              Thi thử
            </Link>
          )}
          {exam.kind === "oral" && isPublished && (
            <Link
              href={`/instructor/courses/${courseSegment}/exams/${exam.id}/live`}
              className="btn btn-secondary btn-sm"
            >
              Live
            </Link>
          )}
          {exam.kind === "oral" && attemptCount > 0 && (
            <Link
              href={`/instructor/courses/${courseSegment}/exams/${exam.id}/grading`}
              className="btn btn-secondary btn-sm"
            >
              Chấm bài
            </Link>
          )}
          {exam.kind === "written" && (
            <PublishBar examId={exam.id} status={exam.status} mock={exam.mockMode} />
          )}
          {exam.kind === "oral" && (
            <DeleteOralExamButton
              examId={exam.id}
              examTitle={exam.title}
              redirectTo="/instructor/oral-exams"
            />
          )}
        </div>
      </div>

      {isPublished && hasAttempts && (
        <div className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Đã có {attemptCount} lượt thi. Chỉ tiêu đề và mô tả còn chỉnh sửa
          được. Các trường khác đã khoá để giữ tính công bằng.
        </div>
      )}

      <div className="mt-6">
        <ExamTabs
          courseId={courseSegment}
          examId={exam.id}
          active={activeTab}
          kind={exam.kind}
          badges={{
            content: exam.questions.filter((q) => q.skillTags.length === 0)
              .length,
          }}
        />
      </div>

      {activeTab === "overview" && (
        <div className="mt-6">
          <ExamMetaForm
            mode="edit"
            courseId={exam.courseId}
            examId={exam.id}
            courseLabel={exam.course?.title ?? null}
            lockedFields={lockedFields}
            initial={{
              title: exam.title,
              description: exam.description ?? "",
              durationMin: exam.durationMin,
              openAt: toLocalInput(exam.openAt),
              closeAt: toLocalInput(exam.closeAt),
              attemptPolicy: exam.attemptPolicy,
              maxAttempts: exam.maxAttempts,
              gradingMode: exam.gradingMode,
              proctoringLevel: exam.proctoringLevel,
              shuffleQuestions: exam.shuffleQuestions,
              shuffleOptions: exam.shuffleOptions,
              showResultsAfterSubmit: exam.showResultsAfterSubmit,
              purpose: exam.purpose,
              kind: exam.kind,
              answerMode: exam.answerMode,
              language: exam.language,
              examinerInstructions: exam.examinerInstructions ?? "",
              oralWarmup: exam.oralWarmup,
              oralFeedbackMode: exam.oralFeedbackMode,
              oralClosingSummary: exam.oralClosingSummary,
            }}
          />
        </div>
      )}

      {activeTab === "materials" && (
        <div className="mt-6">
          <OralMaterialsPanel
            examId={exam.id}
            editable={exam.status === "draft"}
          />
        </div>
      )}

      {activeTab === "organize" && (
        <div className="mt-6 space-y-4">
          <section className="rounded border border-default bg-white p-5">
            <h2 className="mb-1 text-base font-semibold">Tổ chức buổi vấn đáp</h2>
            <p className="mb-4 text-sm text-faint">
              Mở buổi để học viên đã ghi danh tự vào thi, và phát mã tham gia
              cho học viên khác (lớp mời ngoài, chưa ghi danh).
            </p>
            {oralQuota && !oralQuota.allowed && (
              <PlanLimitNotice
                details={{ ...oralQuota, key: "ai_oral.monthly_attempts" }}
                className="mb-4"
              />
            )}
            {oralOwnerOutOfTokens && (
              <p className="banner-warning mb-4 text-sm" role="status">
                {ORAL_OWNER_NO_TOKENS_TEACHER_TEXT}
              </p>
            )}
            {oralQuota && oralQuota.allowed && oralQuota.limit != null && oralQuota.used >= 0.8 * oralQuota.limit && (
              <p className="banner-info mb-4 text-sm" role="status">
                Thầy/cô đã dùng {new Intl.NumberFormat("vi-VN").format(oralQuota.used)}/
                {new Intl.NumberFormat("vi-VN").format(oralQuota.limit)} lượt vấn đáp AI của gói tháng này.
              </p>
            )}
            <OralSessionControl
              examId={exam.id}
              examStatus={exam.status}
              sessionOpen={oralSession.open}
              joinCode={oralSession.joinCode}
              examDurationMin={exam.durationMin}
              durationOverrideMin={oralSession.durationOverrideMin}
              attemptCount={attemptCount}
            />
          </section>

          {oralSession.open && (
            <div className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
              Học viên đã ghi danh khoá học tự vào thi từ trang khoá học (mục
              Đề thi) sau khi đăng nhập. Học viên khác (chưa ghi danh, lớp mời
              ngoài…) đăng nhập rồi nhập mã tham gia ở trên.
            </div>
          )}
        </div>
      )}

      {activeTab === "content" && (
        <>
          {exam.kind !== "oral" && exam.purpose !== "survey" && (
            <MockExamPanel
              examId={exam.id}
              initialMockMode={exam.mockMode}
              initialAllowMock={exam.allowMock}
              initialAllowPractice={exam.allowPractice}
              locked={exam.status !== "draft" || hasAttempts}
              lockedReason={
                exam.status !== "draft"
                  ? "Đề đã xuất bản nên không đổi chế độ hay giờ phần được."
                  : undefined
              }
            />
          )}
          <section className="mt-6 rounded border border-default bg-white p-5">
            <h2 className="mb-1 text-base font-semibold">
              {exam.purpose === "survey" ? "Nội dung phiếu khảo sát" : "Nội dung bài thi"}
            </h2>
            <p className="mb-4 text-sm text-faint">
              {exam.status === "archived"
                ? "Bài thi đã lưu trữ — nội dung khoá, không sửa được."
                : exam.purpose === "survey"
                  ? "Chia phiếu thành các phần, mỗi phần có lời dẫn và lần đo dùng phần đó. Câu hỏi không có đáp án đúng; đặt mã câu để làm tiêu đề cột khi xuất Excel."
                  : "Thêm câu hỏi từ ngân hàng, hoặc tự soạn. Gắn skill là tuỳ chọn (cần nếu muốn cá nhân hoá phản hồi)."}
            </p>
            {isPublished && hasAttempts && (
              <div className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                ⚠ Đề đã có {attemptCount} lượt thi. Sửa nội dung/đáp án câu hỏi có
                thể làm điểm & đáp án của các bài đã nộp không còn khớp — cân nhắc
                chấm lại nếu cần.
              </div>
            )}
            <ContentManager
              examId={exam.id}
              courseId={courseSegment}
              editable={exam.status !== "archived"}
              passages={exam.passages.map((p) => ({
                id: p.id,
                title: p.title,
                contentJson: p.contentJson,
                audioPolicy: p.audioPolicy,
                maxAudioPlays: p.maxAudioPlays,
                revealMode: p.revealMode,
                orderIndex: p.orderIndex,
                surveyPhase: p.surveyPhase,
                skills: p.skillTags.map((t) => ({
                  id: t.skill.id,
                  code: t.skill.code,
                  name: t.skill.name,
                })),
              }))}
              questions={exam.questions.map((q) => ({
                id: q.id,
                type: q.type,
                prompt: q.prompt,
                points: q.points,
                passageId: q.passageId,
                config: q.config as Record<string, unknown>,
                orderInExam: q.orderInExam,
                orderInPassage: q.orderInPassage,
                bankCode: q.fromBank?.bankQuestion.code ?? null,
                sectionId: q.sectionItem?.sectionId ?? null,
                skills: q.skillTags.map((t) => ({
                  id: t.skill.id,
                  code: t.skill.code,
                  name: t.skill.name,
                })),
              }))}
              survey={exam.purpose === "survey"}
            />
          </section>

          {/* Phiếu Khảo sát không chia "phần chấm điểm" (trọng số, bảng quy đổi) — phần của phiếu là đoạn văn. */}
          {exam.purpose !== "survey" && <SectionsPanel examId={exam.id} />}
        </>
      )}
    </main>
  );
}
