import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import {
  assertCanEditExam,
  CourseAuthzError,
  getRoomScope,
  listExamAiSuggestions,
  rubricOfConfig,
  type ExamAiSuggestionView,
} from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import GradeForm from "./GradeForm";
import EssayRubric, { essayRubricOf } from "./EssayRubric";
import OralAttemptsList from "./OralAttemptsList";
import OralRubricEditor from "./OralRubricEditor";
import OralAiBatchPanel from "./OralAiBatchPanel";
import RegradeAllButton from "./RegradeAllButton";
import EssayRubricPanel from "./EssayRubricPanel";
import EssayAiBatchPanel from "./EssayAiBatchPanel";
import SuspectedInstructionNotice from "@/components/SuspectedInstructionNotice";
import EssayApplyCheckbox from "./EssayApplyCheckbox";
import SafeHtml from "@/components/SafeHtml";
import { plainToRichHtml } from "@/lib/richText";
import { formatDateTime } from "@/lib/datetime";
import { apiUrl } from "@/lib/apiUrl";
import { StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function GradingInboxPage(
  props: {
    params: Promise<{ id: string; examId: string }>;
    searchParams?: Promise<{ cau?: string; deXuat?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/instructor/courses/${params.id}/exams/${params.examId}/grading`,
    );
  }
  const exam = await prisma.exam.findUnique({
    where: { id: params.examId },
    select: {
      id: true,
      title: true,
      courseId: true,
      createdById: true,
      kind: true,
      oralRubricText: true,
    },
  });
  if (!exam) notFound();
  if ((exam.courseId ?? "none") !== params.id) notFound();
  const courseSegment = exam.courseId ?? "none";

  // A6.4 — Vấn đáp AI chấm theo TỪNG LƯỢT THI (transcript hội thoại), không
  // theo từng câu hỏi như thi viết — ExamAnswer không tồn tại cho oral. Bản
  // này cũng chưa có khái niệm room-grader cho vấn đáp (chỉ SV đăng nhập +
  // ghi danh, xem oral-attempts.ts) nên chỉ giảng viên thật mới chấm được.
  if (exam.kind === "oral") {
    try {
      await assertCanEditExam(session.user.id, exam);
    } catch (e) {
      if (e instanceof CourseAuthzError) redirect("/instructor/courses");
      throw e;
    }
    const attempts = await prisma.examAttempt.findMany({
      where: { examId: exam.id, status: { in: ["submitted", "auto_submitted", "graded"] } },
      select: {
        id: true,
        submittedAt: true,
        status: true,
        user: { select: { displayName: true, email: true } },
        oralEvaluation: {
          select: { aiSuggestedScore: true, instructorScore: true, status: true },
        },
      },
      orderBy: { submittedAt: "asc" },
    });

    return (
      <main>
        <Link
          href={`/instructor/courses/${courseSegment}/exams/${exam.id}`}
          className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
        >
          ← {exam.title}
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Chấm vấn đáp</h1>
            <p className="mt-1 text-sm text-faint">
              Chỉ hiện các lượt thi đã kết thúc. AI chỉ đề xuất điểm — điểm
              chính thức do bạn duyệt/sửa trong từng lượt.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <a
              href={apiUrl(`/api/exams/${exam.id}/oral-export/scores`)}
              className="rounded border border-default px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
            >
              Xuất điểm (Excel)
            </a>
          </div>
        </div>

        <div className="mt-4">
          <OralRubricEditor examId={exam.id} initialRubric={exam.oralRubricText ?? ""} />
        </div>

        {attempts.length > 0 && <OralAiBatchPanel examId={exam.id} />}

        {attempts.length === 0 ? (
          <p className="mt-6 rounded border border-dashed border-default px-4 py-6 text-center text-sm text-faint">
            Chưa có lượt vấn đáp nào kết thúc.
          </p>
        ) : (
          <OralAttemptsList
            examId={exam.id}
            gradingPath={`/instructor/courses/${courseSegment}/exams/${exam.id}/grading`}
            attempts={attempts.map((a) => ({
              id: a.id,
              studentLabel: a.user?.displayName ?? a.user?.email ?? "Sinh viên",
              email: a.user?.email ?? null,
              submittedAtLabel: a.submittedAt ? formatDateTime(a.submittedAt) : null,
              graded: a.status === "graded",
              aiSuggestedScore: a.oralEvaluation?.aiSuggestedScore ?? null,
              instructorScore: a.oralEvaluation?.instructorScore ?? null,
            }))}
          />
        )}
      </main>
    );
  }

  // P1 — instructor-tier (incl. non-editing-teacher/teaching-assistant, via
  // getRoomScope's canGradeCourse check) OR room grader. Graders see only
  // their rooms.
  const roomScope = await getRoomScope(session.user.id, exam.id);
  const isInstructor = roomScope.isInstructor;
  const scope = isInstructor ? null : roomScope;
  if (!isInstructor && (!scope || scope.graderRoomIds.length === 0)) {
    redirect("/instructor/courses");
  }

  // Restrict to candidates of grader's rooms when not instructor.
  let candidateIdFilter: { in: string[] } | undefined;
  if (!isInstructor && scope) {
    const cands = await prisma.examCandidate.findMany({
      where: { examId: exam.id, roomId: { in: scope.graderRoomIds } },
      select: { id: true },
    });
    candidateIdFilter = { in: cands.map((c) => c.id) };
  }

  // Rubric + chấm AI hàng loạt chỉ cho người SỬA được đề (người chấm theo phòng, trợ giảng chỉ chấm tay).
  let canEdit = false;
  try {
    await assertCanEditExam(session.user.id, exam);
    canEdit = true;
  } catch (e) {
    if (!(e instanceof CourseAuthzError)) throw e;
  }
  const essayQuestions = canEdit
    ? await prisma.examQuestion.findMany({
        where: { examId: exam.id, type: "essay" },
        orderBy: { orderInExam: "asc" },
        select: { id: true, prompt: true, points: true, config: true },
      })
    : [];
  const questionLabel = new Map(essayQuestions.map((q, i) => [q.id, `Câu tự luận ${i + 1}`]));
  const filterQuestionId =
    searchParams?.cau && essayQuestions.some((q) => q.id === searchParams.cau) ? searchParams.cau : null;
  const onlyWithSuggestion = canEdit && searchParams?.deXuat === "1";

  // Pending (essay/short awaiting manual grade).
  const pendingAll = await prisma.examAnswer.findMany({
    where: {
      needsGrading: true,
      attempt: {
        examId: exam.id,
        ...(candidateIdFilter ? { candidateId: candidateIdFilter } : {}),
      },
      question: { type: { in: ["essay", "short_answer"] } },
      ...(filterQuestionId ? { questionId: filterQuestionId } : {}),
    },
    orderBy: [{ attempt: { submittedAt: "asc" } }, { updatedAt: "asc" }],
    select: pendingShape,
  });
  // Đề xuất AI đã lưu (chấm hàng loạt hoặc nút "Gợi ý chấm" lần trước).
  const suggestions: Map<string, ExamAiSuggestionView> = canEdit
    ? await listExamAiSuggestions(
        session.user.id,
        exam.id,
        pendingAll.map((a) => a.id),
      )
    : new Map();
  const pending = onlyWithSuggestion ? pendingAll.filter((a) => suggestions.has(a.id)) : pendingAll;
  const readyAnswerIds = pending
    .filter((a) => {
      const sg = suggestions.get(a.id);
      return !!sg && !sg.stale && !sg.suspectedInstruction;
    })
    .map((a) => a.id);

  // Graded — essay/short with a manualScore. Lets the instructor regrade.
  const graded = await prisma.examAnswer.findMany({
    where: {
      needsGrading: false,
      manualScore: { not: null },
      attempt: {
        examId: exam.id,
        ...(candidateIdFilter ? { candidateId: candidateIdFilter } : {}),
      },
      question: { type: { in: ["essay", "short_answer"] } },
    },
    orderBy: { gradedAt: "desc" },
    take: 50,
    select: pendingShape,
  });

  return (
    <main>
      <Link
        href={`/instructor/courses/${courseSegment}/exams/${exam.id}`}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← {exam.title}
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Chấm bài</h1>
          <p className="mt-1 text-sm text-faint">
            Chỉ hiển thị câu tự luận (Essay) và trả lời ngắn (Short) cần chấm tay.
            Sau khi sửa đáp án trắc nghiệm, bấm “Chấm lại tất cả”.
          </p>
        </div>
        <RegradeAllButton examId={exam.id} />
      </div>

      {canEdit && essayQuestions.length > 0 && (
        <>
          <EssayRubricPanel
            questions={essayQuestions.map((q) => ({
              id: q.id,
              label: questionLabel.get(q.id) ?? "Câu tự luận",
              promptExcerpt: excerpt(q.prompt),
              points: q.points,
              rubric: rubricOfConfig(q.config),
            }))}
          />
          <EssayAiBatchPanel
            examId={exam.id}
            questions={essayQuestions.map((q) => ({ id: q.id, label: questionLabel.get(q.id) ?? "Câu tự luận" }))}
            readyAnswerIds={readyAnswerIds}
          />
        </>
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-faint">
          Chờ chấm ({pending.length})
        </h2>
        {canEdit && essayQuestions.length > 0 && (
          <PendingFilters
            basePath={`/instructor/courses/${courseSegment}/exams/${exam.id}/grading`}
            questions={essayQuestions.map((q) => ({ id: q.id, label: questionLabel.get(q.id) ?? "Câu tự luận" }))}
            questionId={filterQuestionId}
            onlyWithSuggestion={onlyWithSuggestion}
          />
        )}
        {pending.length === 0 ? (
          <p className="rounded border border-dashed border-default px-4 py-6 text-center text-sm text-faint">
            Không có bài nào đang chờ chấm.
          </p>
        ) : (
          <ul className="space-y-3">
            {pending.map((a) => (
              <li key={a.id}>
                <AnswerCard item={a} initialEditing suggestion={suggestions.get(a.id) ?? null} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-faint">
          Đã chấm ({graded.length})
        </h2>
        {graded.length === 0 ? (
          <p className="rounded border border-dashed border-default px-4 py-6 text-center text-sm text-faint">
            Chưa có bài nào được chấm.
          </p>
        ) : (
          <ul className="space-y-3">
            {graded.map((a) => (
              <li key={a.id}>
                <AnswerCard item={a} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

const pendingShape = {
  id: true,
  questionId: true,
  attemptId: true,
  answerJson: true,
  manualScore: true,
  comment: true,
  gradedAt: true,
  attempt: {
    select: {
      submittedAt: true,
      // A5.8 — candidate attempts (open_code / assigned_code) carry the
      // submitter's details in candidate.metadata, not a User row.
      candidateDisplayName: true,
      user: {
        select: { id: true, displayName: true, email: true },
      },
      candidate: {
        select: { displayName: true, metadata: true },
      },
    },
  },
  question: {
    select: { type: true, prompt: true, points: true, config: true },
  },
} as const;

type AnswerItem = {
  id: string;
  questionId: string;
  attemptId: string;
  answerJson: unknown;
  manualScore: number | null;
  comment: string | null;
  gradedAt: Date | null;
  attempt: {
    submittedAt: Date | null;
    // A5.8 — null for candidate attempts (open_code / assigned_code).
    candidateDisplayName: string | null;
    user: { id: string; displayName: string; email: string } | null;
    candidate: { displayName: string; metadata: unknown } | null;
  };
  question: { type: string; prompt: string; points: number; config: unknown };
};

/** Pull a string field out of the candidate's free-form metadata JSON. */
function metaStr(metadata: unknown, key: string): string {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>)[key];
    if (typeof v === "string") return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
}

function AnswerCard({
  item,
  initialEditing,
  suggestion,
}: {
  item: AnswerItem;
  initialEditing?: boolean;
  suggestion?: ExamAiSuggestionView | null;
}) {
  const text =
    typeof item.answerJson === "object" && item.answerJson !== null && "text" in item.answerJson
      ? String((item.answerJson as { text: unknown }).text ?? "")
      : "";
  const rubric = essayRubricOf(item.question.type, item.question.config);
  const meta = item.attempt.candidate?.metadata;
  const name =
    item.attempt.user?.displayName ??
    item.attempt.candidate?.displayName ??
    item.attempt.candidateDisplayName ??
    "Thí sinh";
  const email = item.attempt.user?.email || metaStr(meta, "email");
  const studentCode = metaStr(meta, "studentCode");
  const phone = metaStr(meta, "phone");
  const klass = metaStr(meta, "class");
  const details: Array<[string, string]> = [
    ["MSSV", studentCode],
    ["Lớp", klass],
    ["SĐT", phone],
    ["Email", email],
  ].filter(([, v]) => v !== "") as Array<[string, string]>;
  return (
    <div className="rounded-lg border border-default bg-white p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-sm font-medium">{name}</span>
          {details.length > 0 && (
            <span className="ml-2 text-xs text-faint">
              {details.map(([k, v]) => `${k}: ${v}`).join(" · ")}
            </span>
          )}
        </div>
        <span className="text-xs text-faint">
          {item.question.type === "essay" ? "Tự luận" : "Trả lời ngắn"} ·{" "}
          {item.question.points} điểm
          {item.attempt.submittedAt &&
            ` · Nộp ${formatDateTime(item.attempt.submittedAt)}`}
        </span>
      </div>
      <p className="mb-1 text-sm font-medium">Đề:</p>
      <SafeHtml
        html={plainToRichHtml(item.question.prompt)}
        className="prose prose-sm mb-3 max-w-none rounded bg-slate-50 px-3 py-2 dark:prose-invert"
      />
      <EssayRubric rubric={rubric} />
      <p className="mb-1 text-sm font-medium">Bài làm:</p>
      <p className="mb-3 whitespace-pre-wrap rounded border border-default px-3 py-2 text-sm">
        {text || <em className="text-faint">(học viên không trả lời)</em>}
      </p>
      {suggestion?.suspectedInstruction && item.manualScore === null && (
        <div className="mb-3">
          <SuspectedInstructionNotice quote={suggestion.suspectedInstruction} />
        </div>
      )}
      {suggestion && item.manualScore === null && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
          <span>
            AI đề xuất <b>{suggestion.suggestedScore}</b>/{item.question.points} điểm
            {suggestion.stale && " · chấm theo rubric cũ (rubric đã sửa — nên chấm lại)"}
            {!suggestion.hadRubric && !suggestion.stale && " · chấm khi chưa có rubric"}
          </span>
          {!suggestion.stale && !suggestion.suspectedInstruction && <EssayApplyCheckbox answerId={item.id} />}
        </div>
      )}
      {/* key theo đề xuất: GradeForm giữ điểm/phản hồi trong state, nên khi lô AI chạy xong và trang tự làm mới thì
          phải dựng lại form để điền sẵn đề xuất mới (không thì ô điểm vẫn 0 dù thẻ đã hiện "AI đề xuất"). */}
      <GradeForm
        key={`${item.id}:${suggestion && item.manualScore === null ? `${suggestion.updatedAt.getTime()}:${suggestion.stale ? "stale" : "fresh"}` : "none"}`}
        answerId={item.id}
        maxScore={item.question.points}
        initialScore={item.manualScore}
        initialComment={item.comment ?? ""}
        defaultOpen={initialEditing && item.manualScore === null}
        graded={item.manualScore !== null}
        aiSuggestion={
          suggestion && item.manualScore === null
            ? {
                score: suggestion.suggestedScore,
                reasoning: suggestion.reasoning,
                stale: suggestion.stale,
                suspectedInstruction: suggestion.suspectedInstruction,
              }
            : null
        }
      />
    </div>
  );
}

/** Đoạn đầu của đề bài (bỏ thẻ HTML) để nhận ra câu nào trong khối rubric. */
function excerpt(prompt: string, max = 140): string {
  const t = prompt.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Bộ lọc danh sách chờ chấm: theo câu và "chỉ bài có đề xuất AI". Là liên kết thường (lọc ở máy chủ). */
function PendingFilters({
  basePath,
  questions,
  questionId,
  onlyWithSuggestion,
}: {
  basePath: string;
  questions: { id: string; label: string }[];
  questionId: string | null;
  onlyWithSuggestion: boolean;
}) {
  const href = (cau: string | null, deXuat: boolean) => {
    const qs = new URLSearchParams();
    if (cau) qs.set("cau", cau);
    if (deXuat) qs.set("deXuat", "1");
    const q = qs.toString();
    return q ? `${basePath}?${q}` : basePath;
  };
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs ${active ? "border-violet-500 bg-violet-50 font-medium text-violet-900" : "border-default hover:bg-slate-50"}`;
  return (
    <nav className="mb-3 flex flex-wrap items-center gap-2" aria-label="Lọc bài chờ chấm">
      <Link href={href(null, onlyWithSuggestion)} className={chip(!questionId)}>
        Tất cả câu
      </Link>
      {questions.map((q) => (
        <Link key={q.id} href={href(q.id, onlyWithSuggestion)} className={chip(questionId === q.id)}>
          {q.label}
        </Link>
      ))}
      <span className="mx-1 text-faint">|</span>
      <Link href={href(questionId, !onlyWithSuggestion)} className={chip(onlyWithSuggestion)}>
        Chỉ bài có đề xuất AI
      </Link>
    </nav>
  );
}
