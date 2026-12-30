import { viewerIsAdmin } from "@/lib/adminPage";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { VIRTUAL_LECTURERS } from "@feedbackme/core-lms";
import { requireAdmin } from "@/lib/session";
import { listProductions } from "@/lib/courseFactory/production";
import { formatPrice, isFree } from "@/lib/formatPrice";
import { profileForCourse } from "@/lib/courseProfiles";
import StatusBadge from "@/components/ui/StatusBadge";
import { loadProfiles } from "../../tien-do-hoc-lieu/loadMaterials";
import CourseSettings from "./CourseSettings";
import { CompileSection } from "./CompileSection";
import { ContentSection } from "./ContentSection";
import { CourseTabs, courseView } from "./CourseTabs";

export const dynamic = "force-dynamic";

const STATUS = {
  draft: { label: "Nháp", tone: "neutral" },
  published: { label: "Đã publish", tone: "success" },
  archived: { label: "Lưu trữ", tone: "warning" },
} as const;

/** Trang quản trị một khoá, khoá nào cũng cùng một bố cục: đầu trang, rồi các tab (thầy Lâm 12/12/2026). */
export default async function AdminCourseDetailPage(
  props: { params: Promise<{ courseId: string }>; searchParams: Promise<{ xem?: string; b?: string; l?: string }> }
) {
  if (!(await viewerIsAdmin())) return null;
  const searchParams = await props.searchParams;
  const params = await props.params;
  if (!(await requireAdmin())) redirect("/signin?callbackUrl=/admin/courses");
  const [row, orgs, profiles, productions] = await Promise.all([
    prisma.course.findUnique({
      where: { id: params.courseId },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        priceCents: true,
        currency: true,
        publicAccess: true,
        isSample: true,
        virtualLecturerMode: true,
        virtualLecturerCode: true,
        learnerSampleAt: true,
        enrollMode: true,
        organizationId: true,
        _count: { select: { accessPlans: { where: { isActive: true } } } },
      },
    }),
    prisma.organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    loadProfiles(),
    listProductions(),
  ]);
  if (!row) notFound();

  const view = courseView(searchParams.xem);
  const unit = profileForCourse(profiles, row).unit;
  const creating = productions.some((p) => p.courseId === row.id);
  const plans = row._count.accessPlans;
  const status = STATUS[row.status as keyof typeof STATUS];

  return (
    <main>
      <Link href="/admin/courses" className="link inline-flex items-center gap-1 text-sm">
        ← Khoá học
      </Link>
      <header className="mb-6 mt-3 space-y-2">
        <h1 className="h-display text-2xl font-bold sm:text-3xl">{row.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {status && <StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
          <span className="font-medium tabular-nums">{isFree(row.priceCents) ? "Miễn phí" : formatPrice(row.priceCents!, row.currency)}</span>
          <span>{plans === 0 ? "Chưa có gói bán" : `${plans} gói đang bán`}</span>
          <span className="text-faint">{row.slug}</span>
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={`/instructor/courses/${row.id}`} prefetch={false} className="btn-primary btn-sm">
            Mở khoá học
          </Link>
          {creating && (
            <Link href={`/admin/tao-khoa/${row.id}`} prefetch={false} className="btn-secondary btn-sm">
              Dàn bài và sinh khoá
            </Link>
          )}
          <Link href={`/admin/courses/${row.id}/access-plans`} prefetch={false} className="btn-secondary btn-sm">
            Gói bán
          </Link>
          <Link href={`/admin/courses/${row.id}/narrations`} prefetch={false} className="btn-secondary btn-sm">
            Giọng đọc
          </Link>
        </div>
      </header>
      <CourseTabs view={view} unit={unit} />
      {view === "cai-dat" ? (
        <CourseSettings
          course={{
            id: row.id,
            title: row.title,
            status: row.status,
            priceCents: row.priceCents,
            publicAccess: row.publicAccess,
            enrollMode: row.enrollMode,
            isSample: row.isSample,
            isLearnerSample: row.learnerSampleAt !== null,
            virtualLecturerMode: row.virtualLecturerMode,
            virtualLecturerCode: row.virtualLecturerCode,
            organizationId: row.organizationId,
          }}
          orgs={orgs}
          lecturers={VIRTUAL_LECTURERS.map((l) => ({ code: l.code, name: l.name, gender: l.gender }))}
        />
      ) : (
        <Suspense key={view} fallback={<div className="card h-32 animate-pulse" aria-busy="true" aria-label="Đang tải" />}>
          {view === "bien-soan" ? (
            <CompileSection slug={row.slug} title={row.title} />
          ) : (
            <ContentSection slug={row.slug} title={row.title} view={view} book={Number(searchParams.b)} lessonId={searchParams.l} />
          )}
        </Suspense>
      )}
    </main>
  );
}
