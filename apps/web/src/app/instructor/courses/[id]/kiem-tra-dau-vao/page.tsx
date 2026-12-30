import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CourseAuthzError, getPlacementSettings } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import PlacementForm from "./PlacementForm";

export const dynamic = "force-dynamic";

/** Thiết lập kiểm tra đầu vào: chọn đề, mức điểm của từng trình độ, chương thuộc trình độ nào. */
export default async function PlacementSettingsPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${id}/kiem-tra-dau-vao`);
  let s;
  try {
    s = await getPlacementSettings(session.user.id, id);
  } catch (e) {
    if (e instanceof CourseAuthzError && e.code === "not_found") notFound();
    if (e instanceof CourseAuthzError) redirect("/instructor/courses");
    throw e;
  }
  return (
    <main className="max-w-3xl">
      <Link href={`/instructor/courses/${id}`} className="text-sm font-medium text-lime-700 hover:underline dark:text-lime-400">← {s.courseTitle}</Link>
      <h1 className="mt-3 text-h2">Kiểm tra đầu vào</h1>
      <p className="mt-2 text-body text-muted">
        Sinh viên mới làm bài này ở đầu trang khoá để biết trình độ nghe và bài nên bắt đầu. Kết quả chỉ để gợi ý, mọi bài vẫn mở được.
      </p>
      {s.exams.length === 0 ? (
        <div className="card mt-6">
          <h2 className="text-h4">Khoá chưa có đề dùng được</h2>
          <p className="mt-2 text-body">
            {s.current
              ? "Đề đang dùng không còn xuất bản hoặc không còn là đề thi thử, nên sinh viên mới không thấy bài kiểm tra."
              : "Tạo một đề thi thử trong khoá này, thêm câu hỏi và audio, xuất bản đề rồi quay lại đây."}
          </p>
          <Link href={`/instructor/courses/${id}/exams`} className="btn-primary mt-4 inline-flex">Mở mục Đề thi của khoá</Link>
        </div>
      ) : (
        <PlacementForm courseId={id} settings={s} />
      )}
    </main>
  );
}
