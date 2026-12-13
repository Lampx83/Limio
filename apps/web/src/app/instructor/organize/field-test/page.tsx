import { redirect } from "next/navigation";
import Link from "next/link";
import { getPlanLimit } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import OrganizeLayout from "../OrganizeLayout";
import QuickExamForm from "../../exams/quick/QuickExamForm";

export const dynamic = "force-dynamic";

/** Thử nghiệm câu hỏi — tạo mới + lịch sử các đợt thử. */
export default async function OrganizeFieldTestPage(
  props: {
    searchParams: Promise<{ examId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id)
    redirect("/signin?callbackUrl=/instructor/organize/field-test");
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
      // Ngoại lệ duy nhất: phiếu Khảo sát không có đáp án để đo chất lượng câu.
      purpose: { not: "survey" },
      // KHÔNG lọc theo purpose (ngoài Khảo sát). Thử nghiệm là tính chất của BUỔI THI, nên
      // gói đề bình thường cũng đem đo chất lượng câu hỏi được — đó mới là
      // việc giáo viên hay làm. Lọc `purpose: "field_test"` như trước khiến
      // danh sách luôn rỗng, vì mọi đường tạo gói đề đều ghi cứng
      // "assessment" và không màn nào cho đổi lúc tạo.
      questions: { some: {} },
    },
    select: {
      id: true,
      title: true,
      courseId: true,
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
      title="Thử nghiệm câu hỏi"
      blurb="Đo chất lượng câu hỏi trước khi kết nạp vào ngân hàng. Mặc định không hiện đáp án để không đốt câu hỏi."
      historyType="field-test"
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
          purpose="field_test"
          courses={courses}
          papers={papers.map((p) => ({
            id: p.id,
            title: p.title,
            courseTitle: p.courseId ? (courseTitleById.get(p.courseId) ?? "") : "Đề độc lập",
            questionCount: p._count.questions,
          }))}
        />
      )}
    </OrganizeLayout>
  );
}
