import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { canEditCourse } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import ExamMetaForm from "../ExamMetaForm";
import MockTemplatePicker from "../MockTemplatePicker";

export const dynamic = "force-dynamic";

/** Local datetime string suitable for <input type="datetime-local">. */
function toLocalInput(d: Date): string {
  const tz = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 16);
}

export default async function NewExamPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/instructor/courses/${params.id}/exams/new`);
  }
  const course = await prisma.course.findUnique({
    where: { id: params.id },
    select: { id: true, title: true },
  });
  if (!course) notFound();
  if (!(await canEditCourse(session.user.id, course.id))) {
    redirect("/instructor/courses");
  }
  const now = new Date();
  const inWeek = new Date(now.getTime() + 7 * 24 * 60 * 60_000);

  return (
    <main>
      <Link
        href={`/instructor/courses/${course.id}/exams`}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← Bài thi
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Tạo bài thi mới</h1>
      <p className="mt-1 text-sm text-faint">
        Bước 1 trong 3 — đặt thông số bài thi. Sau khi tạo, bạn sẽ thêm đoạn bài
        đọc và câu hỏi.
      </p>

      <MockTemplatePicker courseId={course.id} />

      <h2 className="mt-8 text-base font-semibold">Hoặc tạo đề thường</h2>
      <div className="mt-3">
        <ExamMetaForm
          mode="create"
          courseId={course.id}
          fixedKind="written"
          initial={{
            title: "",
            description: "",
            durationMin: 60,
            openAt: toLocalInput(now),
            closeAt: toLocalInput(inWeek),
            attemptPolicy: "single",
            gradingMode: "hybrid",
            proctoringLevel: "basic",
            shuffleQuestions: true,
            shuffleOptions: true,
            showResultsAfterSubmit: true,
            purpose: "assessment",
          }}
        />
      </div>
    </main>
  );
}
