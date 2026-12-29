import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { canViewSession } from "@feedbackme/core-lms";
import { formatDateTime } from "@/lib/datetime";
import { apiUrl } from "@/lib/apiUrl";
import { auth } from "@/lib/auth";
import ResultsPanel from "../../courses/[id]/exams/[examId]/ResultsPanel";

export const dynamic = "force-dynamic";

/**
 * Kết quả của MỘT lần thi.
 *
 * Kết quả nói về "ai đã làm", mà "ai" thuộc buổi thi chứ không thuộc gói đề —
 * nên nó sống ở đây, không phải trong màn hình soạn đề. Gói đề chỉ còn là nội
 * dung.
 *
 * Phân tích câu hỏi ở đây là "câu nào lớp NÀY sai nhiều". Còn "câu này chạy ra
 * sao qua các đợt" thì ở tab Chất lượng của ngân hàng câu hỏi.
 */
export default async function ExamRunPage(
  props: {
    params: Promise<{ sessionId: string }>;
    searchParams: Promise<{ slice?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id)
    redirect(`/signin?callbackUrl=/instructor/exam-runs/${params.sessionId}`);

  const run = await prisma.examSession.findFirst({
    where: { id: params.sessionId },
    select: {
      id: true,
      roundId: true,
      scale: true,
      exam: {
        select: {
          id: true,
          title: true,
          courseId: true,
          durationMin: true,
          kind: true,
          purpose: true,
          course: { select: { instructors: { where: { userId: session.user.id }, select: { userId: true } } } },
        },
      },
      openCode: true,
      opensAt: true,
      closesAt: true,
      timingMode: true,
      status: true,
      durationOverrideMin: true,
      surveyPhase: true,
      surveyOpenToAll: true,
    },
  });
  if (!run) notFound();
  // Xem được nếu là giảng viên của khoá HOẶC được xem đợt chứa ca này (trưởng đợt
  // có thể không phải giảng viên của khoá — trước đây họ nhận 404 dù vừa bấm từ
  // chính trang quản lý đợt).
  const isCourseInstructor = (run.exam.course?.instructors.length ?? 0) > 0;
  // Buổi đơn (không đợt) quyền theo khoá của đề; ca trong đợt quyền theo đợt.
  if (
    !isCourseInstructor &&
    !(await canViewSession(session.user.id, { roundId: run.roundId, examId: run.exam.id }))
  )
    notFound();

  // A6.5 — ResultsPanel bên dưới giả định ExamQuestion/ExamAnswer (câu nào
  // lớp sai nhiều, %điểm theo câu...) — vấn đáp AI không có gì trong số đó
  // và có màn tương ứng riêng (live + chấm bài theo hội thoại).
  if (run.exam.kind === "oral") {
    redirect(`/instructor/courses/${run.exam.courseId}/exams/${run.exam.id}/live`);
  }

  const durationMin = run.durationOverrideMin ?? run.exam.durationMin;

  // Phiếu Khảo sát: không có điểm để tổng hợp — chỉ đếm lượt và cho xuất câu trả lời
  // (docs/tieu-chi/de-thi-khao-sat.md AC7).
  const survey = run.exam.purpose === "survey";
  const surveyCounts = survey
    ? await prisma.examAttempt.groupBy({
        by: ["status"],
        where: { sessionId: run.id },
        _count: { _all: true },
      })
    : [];
  const submittedCount = surveyCounts
    .filter((c) => c.status !== "in_progress")
    .reduce((n, c) => n + c._count._all, 0);
  const inProgressCount = surveyCounts.find((c) => c.status === "in_progress")?._count._all ?? 0;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
      {/* Quay về đúng nơi đã đi từ đó: kỳ thi chính thức thì về trang quản lý đợt. */}
      {run.scale === "formal" && run.roundId ? (
        <Link
          href={`/instructor/exam-rounds/${run.roundId}?tab=results`}
          className="text-sm text-faint hover:underline"
        >
          ← Kết quả của đợt thi
        </Link>
      ) : (
        <Link href="/instructor/organize" className="text-sm text-faint hover:underline">
          ← Tổ chức thi
        </Link>
      )}

      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold">{run.exam.title}</h1>
        {run.openCode && (
          <span className="font-mono text-sm font-semibold tracking-widest text-faint">
            {run.openCode}
          </span>
        )}
      </div>
      <p className="mt-1 text-body text-faint">
        Mở {formatDateTime(run.opensAt)} · {durationMin} phút ·{" "}
        {run.closesAt
          ? `đóng ${formatDateTime(run.closesAt)}`
          : run.timingMode === "manual"
            ? "đóng khi giáo viên bấm"
            : "chưa đặt giờ đóng"}
      </p>
      <p className="mt-1 text-caption text-faint">
        Nội dung câu hỏi của đề thi này soạn ở{" "}
        <Link
          href={`/instructor/courses/${run.exam.courseId ?? "none"}/exams/${run.exam.id}`}
          className="underline"
        >
          mục Đề thi
        </Link>
        .
      </p>

      {survey ? (
        <section className="mt-6 rounded border border-default bg-white p-5">
          <h2 className="text-h4">
            Phiếu khảo sát
            {run.surveyPhase === "pre" ? " — lần trước" : run.surveyPhase === "post" ? " — lần sau" : ""}
          </h2>
          <p className="mt-1 text-body">
            <b>{submittedCount}</b> sinh viên đã nộp phiếu · <b>{inProgressCount}</b> đang làm.
          </p>
          <p className="mt-1 text-body">
            Ai làm được:{" "}
            {run.surveyOpenToAll ? "mọi người có tài khoản Limio, không cần ghi danh khoá" : "chỉ học viên của khoá"}.
          </p>
          <p className="mt-1 text-caption text-faint">
            Phiếu không chấm điểm. Tải câu trả lời ra Excel để phân tích: mỗi lượt nộp một dòng, mỗi câu một cột theo
            mã câu, kèm sheet “Từ điển câu hỏi”.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={apiUrl(`/api/exams/${run.exam.id}/survey-export?sessionId=${run.id}`)}
              download
              className="btn-primary"
            >
              Xuất câu trả lời (Excel)
            </a>
            <a
              href={apiUrl(`/api/exams/${run.exam.id}/survey-export`)}
              download
              className="btn-secondary"
            >
              Xuất mọi lần đo của phiếu
            </a>
          </div>
        </section>
      ) : (
      <div className="mt-6">
        <ResultsPanel
          examId={run.exam.id}
          courseId={run.exam.courseId ?? "none"}
          lockedSessionId={run.id}
          initialSlice={
            searchParams.slice === "grading"
              ? "grading"
              : searchParams.slice === "items"
                ? "items"
                : "students"
          }
        />
      </div>
      )}
    </main>
  );
}
