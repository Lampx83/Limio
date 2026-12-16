import { NextResponse } from "next/server";
import { prisma } from "@feedbackme/db";
import { getCourseAttendanceOverview, type CourseAttendanceOverview } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";
import { buildAttendanceWorkbook } from "@/lib/attendanceWorkbook";
import { contentDisposition, examResultsFilename } from "@/lib/examResultsWorkbook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/courses/[id]/attendance-export?lop= — "Điểm danh" (.xlsx) của trang tổng hợp.
 *
 * Quyền và phạm vi lớp đúng như trang: mọi số liệu đi qua getCourseAttendanceOverview. "all" thì mỗi lớp một sheet;
 * chế độ này không có cột buổi nên đọc lại từng lớp.
 */
export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const lop = new URL(req.url).searchParams.get("lop") ?? undefined;

  let view: CourseAttendanceOverview;
  const classViews: CourseAttendanceOverview[] = [];
  try {
    view = await getCourseAttendanceOverview(userId, params.id, lop);
    if (view.selected === "all") {
      for (const s of view.sections) classViews.push(await getCourseAttendanceOverview(userId, params.id, s.id));
    } else if (view.selected) {
      classViews.push(view);
    }
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
  if (classViews.length === 0) return NextResponse.json({ error: "section_not_found" }, { status: 404 });

  const users = await prisma.user.findMany({
    where: { id: { in: classViews.flatMap((v) => v.rows.map((r) => r.userId)) } },
    select: { id: true, studentCode: true },
  });
  const mssv = new Map(users.map((u) => [u.id, u.studentCode]));
  const labelOf = (id: string | null) => view.sections.find((s) => s.id === id)?.label ?? "Tất cả lớp";

  const exportedAt = new Date();
  const buf = await buildAttendanceWorkbook({
    courseTitle: view.courseTitle,
    exportedAt,
    classes: classViews.map((v) => ({
      label: labelOf(v.selected),
      startsAts: v.meetings.map((m) => m.startsAt),
      rows: v.rows.map((r) => ({ ...r, mssv: mssv.get(r.userId) ?? null })),
    })),
  });

  // Tên lớp đứng trước tên khoá: tên khoá dài bị cắt thì vẫn còn biết tệp của lớp nào.
  const name = examResultsFilename("Điểm danh", `${labelOf(view.selected)} - ${view.courseTitle}`, exportedAt, "xlsx");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": contentDisposition(name),
      "Content-Length": String(buf.length),
      "Cache-Control": "no-store",
    },
  });
}
