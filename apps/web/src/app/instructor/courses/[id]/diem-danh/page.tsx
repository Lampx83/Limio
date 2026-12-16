import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AttendanceError, CourseAuthzError, canGradeCourse, getCourseAttendanceOverview } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import AttendanceOverviewTable from "./AttendanceOverviewTable";

export const dynamic = "force-dynamic";

/** Tổng hợp điểm danh cả khoá: mỗi sinh viên một dòng, mỗi buổi một cột, lọc theo lớp (?lop=). */
export default async function CourseAttendancePage(
  props: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<{ lop?: string | string[] }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${params.id}/diem-danh`);
  const lop = typeof searchParams?.lop === "string" ? searchParams.lop : undefined;

  let view;
  try {
    view = await getCourseAttendanceOverview(session.user.id, params.id, lop);
  } catch (e) {
    if (e instanceof AttendanceError && e.code === "section_not_found") notFound();
    if (e instanceof CourseAuthzError) {
      if (e.code === "not_found") notFound();
      redirect("/instructor/courses");
    }
    throw e;
  }

  // Quản trị trường không có tên trong khoá thì không vào được trang khoá: quay về trang "Lớp và giáo viên" của họ, như trang lớp.
  const backHref = (await canGradeCourse(session.user.id, params.id)) ? `/instructor/courses/${params.id}?tab=sections` : `/org-admin/lop-hoc?khoa=${params.id}`;

  return (
    <main>
      <Link
        href={backHref}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← {view.courseTitle}
      </Link>
      <h1 className="mt-3 text-h2">Tổng hợp điểm danh</h1>
      {view.sections.length === 1 && <p className="mt-1 text-sm text-muted">{view.sections[0]!.label}</p>}
      {/* key: đổi lớp thì ô tìm và cách sắp xếp bắt đầu lại. */}
      <AttendanceOverviewTable key={view.selected ?? "none"} view={view} />
    </main>
  );
}
