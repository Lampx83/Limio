import { Suspense } from "react";
import Link from "next/link";
import { VIRTUAL_LECTURERS } from "@feedbackme/core-lms";
import { listProductions } from "@/lib/courseFactory/production";
import CoursesBrowser from "./CoursesBrowser";
import { Producing } from "./Producing";
import AdminSectionTabs from "../_components/AdminSectionTabs";
import { loadProfiles } from "../tien-do-hoc-lieu/loadMaterials";

export const dynamic = "force-dynamic";

/** Một trang cho cả khoá học lẫn học liệu (thầy Lâm 12/12/2026): tạo khoá mới → giáo trình đang sản xuất → mọi khoá. */
export default async function AdminCoursesPage() {
  const [profiles, productions] = await Promise.all([loadProfiles(), listProductions()]);
  return (
    <main>
      <AdminSectionTabs section="content" />
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-bold sm:text-3xl">Quản lý khoá học</h1>
          <p className="mt-1 text-sm text-muted">Tạo khoá, theo dõi học liệu, quản lý gói bán, tổ chức sở hữu, khoá mẫu và giảng viên ảo.</p>
        </div>
        <Link href="/admin/tao-khoa" prefetch={false} className="btn-primary">
          Tạo khoá mới
        </Link>
      </header>
      {/* đếm học liệu mất vài giây: danh sách khoá hiện trước, phần này đến sau */}
      <Suspense fallback={<div className="card mb-8 h-32 animate-pulse" aria-busy="true" aria-label="Đang tải tiến độ học liệu" />}>
        <Producing />
      </Suspense>
      <h2 className="mb-3 text-h2">Tất cả khoá học</h2>
      <CoursesBrowser
        lecturers={VIRTUAL_LECTURERS.map((l) => ({
          code: l.code,
          name: l.name,
          gender: l.gender,
        }))}
        profiles={profiles.map((p) => ({ key: p.key, courses: p.courses }))}
        producing={productions.map((p) => p.courseId)}
      />
    </main>
  );
}
