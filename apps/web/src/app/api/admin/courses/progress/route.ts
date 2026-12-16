import { NextResponse } from "next/server";
import { prisma } from "@feedbackme/db";
import { requireAdmin } from "@/lib/session";
import { coursePercents } from "@/lib/coursePercent";
import { loadFlows, loadLessonRows, loadProfiles, summarizeCourses } from "@/app/admin/tien-do-hoc-lieu/loadMaterials";
import { loadProjects } from "@/app/admin/tien-do-hoc-lieu/Pipeline";

export const dynamic = "force-dynamic";

/** % biên soạn theo khoá. Đếm mất vài giây nên tách khỏi API danh sách: danh sách hiện trước, cột này đến sau. */
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const [profiles, projects, courses] = await Promise.all([loadProfiles(), loadProjects(), prisma.course.findMany({ select: { id: true, slug: true } })]);
  // đếm bài của mọi khoá, kể cả khoá chưa khai giáo trình
  const [rows, flows] = await Promise.all([loadLessonRows([...profiles, { ...profiles[0]!, courses: "." }]), loadFlows(profiles)]);
  const curricula = summarizeCourses(profiles, rows, flows, projects, Date.now()).map((s) => ({
    courses: s.profile.courses,
    wholeCourse: s.profile.book?.in === "module",
    pct: s.overall.pct,
  }));
  return NextResponse.json({ percents: coursePercents(courses, rows, curricula) });
}
