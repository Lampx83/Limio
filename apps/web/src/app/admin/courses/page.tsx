import { viewerIsAdmin } from "@/lib/adminPage";
import CoursesBrowser from "./CoursesBrowser";
import AdminSectionTabs from "../_components/AdminSectionTabs";

export const dynamic = "force-dynamic";

/** Một trang cho cả khoá học lẫn học liệu (thầy Lâm 12/12/2026): mỗi khoá một dòng, có cột % biên soạn. */
export default async function AdminCoursesPage() {
  if (!(await viewerIsAdmin())) return null;
  return (
    <main>
      <AdminSectionTabs section="content" />
      <h1 className="sr-only">Quản lý khoá học</h1>
      <h2 className="sr-only">Tất cả khoá học</h2>
      <CoursesBrowser />
    </main>
  );
}
