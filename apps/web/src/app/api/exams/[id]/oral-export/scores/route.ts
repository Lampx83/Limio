import { NextResponse } from "next/server";
import { prisma } from "@feedbackme/db";
import { assertCanEditExam, CourseAuthzError } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import {
  buildOralScoresWorkbook,
  contentDisposition,
  examResultsFilename,
  type OralScoresRow,
} from "@/lib/examResultsWorkbook";

export const runtime = "nodejs";

// A6.5 — Xuất điểm vấn đáp AI ra Excel cho cả đề, để GV lưu trữ/báo cáo
// ngoài hệ thống. Chỉ GV có quyền sửa đề mới xuất được (assertCanEditExam,
// cùng authz với trang chấm).
const STATUS_LABEL: Record<string, string> = {
  pending_review: "Chờ duyệt",
  approved: "Đã duyệt (khớp AI)",
  overridden: "Đã sửa (khác AI)",
};

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const exam = await prisma.exam.findUnique({
    where: { id: params.id },
    select: { id: true, title: true, courseId: true, createdById: true, kind: true },
  });
  if (!exam) return NextResponse.json({ error: "exam_not_found" }, { status: 404 });
  if (exam.kind !== "oral") {
    return NextResponse.json({ error: "exam_not_oral" }, { status: 400 });
  }
  try {
    await assertCanEditExam(userId, exam);
  } catch (e) {
    if (e instanceof CourseAuthzError) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    throw e;
  }

  const attempts = await prisma.examAttempt.findMany({
    where: { examId: exam.id, status: { in: ["submitted", "auto_submitted", "graded"] } },
    select: {
      userId: true,
      startedAt: true,
      submittedAt: true,
      status: true,
      session: { select: { title: true, code: true } },
      // Cùng cách đếm với bảng điểm đề thi (results.ts): chỉ sự kiện rời tab.
      _count: { select: { incidents: { where: { type: "tab_blur" } } } },
      user: { select: { displayName: true, email: true, studentCode: true } },
      oralEvaluation: {
        select: {
          aiSuggestedScore: true,
          aiSummary: true,
          instructorScore: true,
          instructorNotes: true,
          status: true,
          gradedAt: true,
        },
      },
    },
    orderBy: { submittedAt: "asc" },
  });

  // Thi nhiều lượt: mỗi SV có thể có nhiều dòng. Đánh số lượt theo thứ tự bắt đầu và đánh dấu lượt được tính
  // điểm = lượt điểm cao nhất (điểm GV chốt, chưa có thì điểm AI đề xuất; hoà → lượt gần nhất).
  const scoreOf = (a: (typeof attempts)[number]) =>
    a.oralEvaluation?.instructorScore ?? a.oralEvaluation?.aiSuggestedScore ?? -1;
  const byUser = new Map<string, typeof attempts>();
  for (const a of attempts) {
    const key = a.userId ?? "";
    byUser.set(key, [...(byUser.get(key) ?? []), a]);
  }
  const attemptNo = new Map<(typeof attempts)[number], number>();
  const counted = new Set<(typeof attempts)[number]>();
  for (const list of Array.from(byUser.values())) {
    const ordered = [...list].sort((x, y) => x.startedAt.getTime() - y.startedAt.getTime());
    ordered.forEach((a, i) => attemptNo.set(a, i + 1));
    counted.add(ordered.reduce((best, a) => (scoreOf(a) >= scoreOf(best) ? a : best)));
  }
  const hasMulti = Array.from(byUser.values()).some((l) => l.length > 1);

  // Khuôn file giống "Bảng điểm" của đề thi (xem buildOralScoresWorkbook). Điểm là điểm giảng viên đã chốt; điểm AI chỉ là đề xuất.
  // Lớp học của sinh viên trong khoá: để phân biệt các lớp cùng thi chung một mã. Lớp mặc định (ẩn) thì để trống.
  const userIds = Array.from(new Set(attempts.flatMap((a) => (a.userId ? [a.userId] : []))));
  const enrollments =
    exam.courseId && userIds.length > 0
      ? await prisma.enrollment.findMany({
          where: { courseId: exam.courseId, userId: { in: userIds } },
          select: { userId: true, section: { select: { name: true, isDefault: true } } },
        })
      : [];
  const classOf = new Map(enrollments.map((e) => [e.userId, e.section.isDefault ? null : e.section.name]));

  const rows: OralScoresRow[] = attempts.map((a) => ({
    displayName: a.user?.displayName ?? "",
    // Do chính sinh viên tự khai ở Cài đặt (không xác thực) — để trống khi chưa khai.
    mssv: a.user?.studentCode ?? null,
    email: a.user?.email ?? null,
    sessionTitle: a.session?.title ?? a.session?.code ?? null,
    className: (a.userId ? classOf.get(a.userId) : null) ?? null,
    tabSwitchCount: a._count.incidents,
    attemptNo: attemptNo.get(a) ?? 1,
    counted: counted.has(a),
    graded: a.status === "graded",
    score: a.oralEvaluation?.instructorScore ?? null,
    aiScore: a.oralEvaluation?.aiSuggestedScore ?? null,
    reviewLabel: STATUS_LABEL[a.oralEvaluation?.status ?? "pending_review"] ?? "Chờ duyệt",
    submittedAt: a.submittedAt,
    gradedAt: a.oralEvaluation?.gradedAt ?? null,
    // Đề xuất cũ bị cắt dở có thể còn là khối JSON thô: không đưa ra file.
    aiSummary: a.oralEvaluation?.aiSummary && !a.oralEvaluation.aiSummary.trimStart().startsWith("{") ? a.oralEvaluation.aiSummary : "",
    instructorNotes: a.oralEvaluation?.instructorNotes ?? "",
  }));

  const exportedAt = new Date();
  const buf = await buildOralScoresWorkbook({
    examTitle: exam.title,
    exportedAt,
    showAttempts: hasMulti,
    totalPoints: 100,
    rows,
  });
  const name = examResultsFilename("Bảng điểm vấn đáp", exam.title, exportedAt, "xlsx");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": contentDisposition(name),
      "content-length": String(buf.length),
    },
  });
}
