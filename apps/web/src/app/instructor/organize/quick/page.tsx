import { redirect } from "next/navigation";
import Link from "next/link";
import { getPlanLimit } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import OrganizeLayout from "../OrganizeLayout";
import QuickExamForm from "../../exams/quick/QuickExamForm";

export const dynamic = "force-dynamic";

/** Link thi nhanh — tạo mới + lịch sử các lần cùng dạng. */
export default async function OrganizeQuickPage(
  props: {
    searchParams: Promise<{ examId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id)
    redirect("/signin?callbackUrl=/instructor/organize/quick");
  const userId = session.user.id;

  const courses = await prisma.course.findMany({
    where: { instructors: { some: { userId } } },
    select: { id: true, title: true },
    orderBy: { updatedAt: "desc" },
  });

  const papers = await prisma.exam.findMany({
    where: { ownerContentItemId: null,
      // Gồm cả đề độc lập (không gắn khoá) do chính mình tạo.
      OR: [
        { courseId: { in: courses.map((c) => c.id) } },
        { courseId: null, createdById: userId },
      ],
      status: { not: "archived" },
      // Đề Khảo sát cũng mở bằng QR ở đây (docs/tieu-chi/de-thi-khao-sat.md AC5).
      purpose: { in: ["assessment", "survey"] },
      // Vấn đáp AI không phát mã/QR — luồng "mở buổi" riêng nằm ngay trên
      // trang quản lý đề (xem OralSessionControl), không qua đây nữa.
      kind: "written",
      questions: { some: {} },
    },
    select: {
      id: true,
      title: true,
      courseId: true,
      purpose: true,
      passages: { where: { surveyPhase: { not: null } }, select: { id: true }, take: 1 },
      _count: { select: { questions: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  const courseTitleById = new Map(courses.map((c) => [c.id, c.title]));
  // Ca tạo ở đây chụp trần theo gói của chính người tạo (người đang xem).
  const planMaxCandidates = await getPlanLimit(userId, "exam.session.max_candidates");

  return (
    <OrganizeLayout
      title="Link thi nhanh"
      blurb="Khảo sát, điểm danh, kiểm tra nhanh trên lớp. Chọn đề thi, đặt thời lượng, bấm Mở."
      historyType="quick"
    >
      {courses.length === 0 && papers.length === 0 ? (
        <p className="text-sm">
          Bạn cần là giảng viên của một khoá học trước đã.{" "}
          <Link href="/instructor/courses/new" className="underline">
            Tạo khoá đầu tiên
          </Link>
          .
        </p>
      ) : (
        <QuickExamForm
          planMaxCandidates={planMaxCandidates}
          // Đi từ một đề sang (?examId=): chọn sẵn đề đó nếu nó có trong danh sách.
          initialPaperId={searchParams.examId}
          purpose="assessment"
          courses={courses}
          papers={papers.map((p) => ({
            id: p.id,
            title: p.title,
            courseTitle: p.courseId ? (courseTitleById.get(p.courseId) ?? "") : "Đề độc lập",
            questionCount: p._count.questions,
            survey: p.purpose === "survey",
            hasPhases: p.purpose === "survey" && p.passages.length > 0,
          }))}
        />
      )}
    </OrganizeLayout>
  );
}
