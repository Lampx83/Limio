import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { canEditExam, getBlueprint, getBlueprintLessonTree } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import BlueprintEditorClient from "./BlueprintEditorClient";

export const dynamic = "force-dynamic";

export default async function BlueprintPage(
  props: {
    params: Promise<{ id: string; examId: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/instructor/courses/${params.id}/exams/${params.examId}/content/blueprint`,
    );
  }
  const userId = session.user.id;

  const exam = await prisma.exam.findUnique({
    where: { id: params.examId },
    select: { id: true, courseId: true, createdById: true, kind: true },
  });
  if (!exam || (exam.courseId ?? "none") !== params.id) notFound();
  if (exam.kind !== "written") notFound();
  if (!(await canEditExam(userId, exam))) {
    redirect("/instructor/courses");
  }
  // Lấy mẫu theo ma trận cần course thật (đọc lesson tree + ngân hàng câu
  // hỏi của course) — đề độc lập không có course để lấy, xem blueprint.ts.
  if (!exam.courseId) {
    return (
      <main>
        <Link
          href={`/instructor/courses/${params.id}/exams/${params.examId}/content`}
          className="text-sm text-faint hover:text-brand-700"
        >
          ← Chọn phương thức khác
        </Link>
        <p className="mt-6 rounded border border-dashed border-default px-4 py-6 text-center text-sm text-faint">
          Đề không gắn khoá học — không lấy mẫu theo ma trận được (cần khoá
          học để lấy lesson tree/ngân hàng câu hỏi). Dùng "Chọn thủ công" để
          tự soạn câu hỏi.
        </p>
      </main>
    );
  }

  const [lessonTree, blueprint] = await Promise.all([
    getBlueprintLessonTree(userId, exam.id),
    getBlueprint(userId, exam.id),
  ]);

  const backHref = `/instructor/courses/${params.id}/exams/${params.examId}/content`;
  const doneHref = `/instructor/courses/${params.id}/exams/${params.examId}?tab=content`;

  return (
    <main>
      <Link href={backHref} className="text-sm text-faint hover:text-brand-700">
        ← Chọn phương thức khác
      </Link>

      <div className="mt-6 max-w-2xl">
        <h1 className="text-2xl font-bold">Theo ma trận đề thi</h1>
        <p className="mt-2 text-meta">
          Thiết lập số câu theo từng chủ đề × mức độ nhận thức. Hệ thống sẽ tự rút câu (đã publish)
          từ ngân hàng theo đúng tỉ lệ này.
        </p>
      </div>

      <div className="mt-6 max-w-4xl">
        <BlueprintEditorClient
          examId={exam.id}
          lessonTree={lessonTree}
          initialBlueprint={blueprint}
          doneHref={doneHref}
        />
      </div>
    </main>
  );
}
