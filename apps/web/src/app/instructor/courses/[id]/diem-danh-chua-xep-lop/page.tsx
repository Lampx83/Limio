import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSectionAttendanceSummary, getUnassignedAttendanceEntry, listSectionAttendedMeetings } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import AttendedMeetings from "../sections/[sectionId]/AttendedMeetings";
import SectionAttendanceSummary from "../sections/[sectionId]/SectionAttendanceSummary";

export const dynamic = "force-dynamic";

/** Điểm danh của học viên chưa được xếp lớp (cả khoá khi khoá chưa chia lớp). Chỉ người quản khoá. */
export default async function UnassignedAttendancePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${params.id}/diem-danh-chua-xep-lop`);
  const userId = session.user.id;

  const entry = await getUnassignedAttendanceEntry(userId, params.id);
  if (!entry) notFound();
  const [course, summary, meetings] = await Promise.all([
    prisma.course.findUnique({ where: { id: params.id }, select: { title: true } }),
    getSectionAttendanceSummary(userId, entry.sectionId),
    listSectionAttendedMeetings(userId, entry.sectionId),
  ]);

  return (
    <main>
      <Link
        href={`/instructor/courses/${params.id}?tab=sections`}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← {course?.title ?? "Khoá học"}
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h2">Điểm danh · {entry.hasOtherSections ? "Chưa xếp lớp" : "Cả khoá"}</h1>
        <Link href={`/instructor/courses/${params.id}/sections/${entry.sectionId}/qr`} className="btn-primary">
          Điểm danh QR
        </Link>
      </div>
      {meetings.length === 0 && <p className="mt-6 text-sm text-muted">Chưa có buổi điểm danh nào.</p>}
      {meetings.length > 0 && (
        <SectionAttendanceSummary summary={summary} overviewHref={`/instructor/courses/${params.id}/diem-danh?lop=${entry.sectionId}`} />
      )}
      <AttendedMeetings courseId={params.id} sectionId={entry.sectionId} meetings={meetings} />
    </main>
  );
}
