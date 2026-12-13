import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AttendanceError, CourseAuthzError, finalizeDueQr, getMeetingAttendance, getMeetingCheckIn, qrSectionLabel } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { formatTime, formatVN } from "@/lib/datetime";
import { getCourseCenterAccess } from "@/lib/centerAccess";
import { meetingCards } from "@/lib/qrClassBlocks";
import AttendanceClient from "./AttendanceClient";
import MeetingCloseCard from "./MeetingCloseCard";
import TeacherCheckInCard from "./TeacherCheckInCard";

export const dynamic = "force-dynamic";

export default async function MeetingAttendancePage(
  props: {
    params: Promise<{ id: string; sectionId: string; meetingId: string }>;
  }
) {
  const params = await props.params;
  const session = await auth();
  const here = `/instructor/courses/${params.id}/sections/${params.sectionId}/meetings/${params.meetingId}`;
  if (!session?.user?.id) redirect(`/signin?callbackUrl=${here}`);

  // Bài làm điểm danh QR đã hết giờ phải được chốt trước khi đọc bảng điểm danh.
  await finalizeDueQr({ meetingId: params.meetingId });

  let view;
  try {
    view = await getMeetingAttendance(session.user.id, params.meetingId);
  } catch (e) {
    if (e instanceof AttendanceError && e.code === "meeting_not_found") notFound();
    if (e instanceof CourseAuthzError) {
      if (e.code === "not_found") notFound();
      // Không được điểm danh buổi này (vd. buổi của giảng viên khác): về trang lớp, nơi họ vẫn xem được lịch.
      redirect(`/instructor/courses/${params.id}/sections/${params.sectionId}`);
    }
    throw e;
  }
  if (view.meeting.courseId !== params.id || view.meeting.sectionId !== params.sectionId) notFound();

  const m = view.meeting;
  const [row, deliveries, checkIn, centerCourse] = await Promise.all([
    prisma.classMeeting.findUnique({
      where: { id: m.id },
      select: {
        startsAt: true,
        closedAt: true,
        adhoc: true,
        section: { select: { name: true, isDefault: true, courseId: true, autoSendSummary: true } },
        qrSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true } },
      },
    }),
    prisma.meetingSummaryDelivery.groupBy({ by: ["status"], where: { meetingId: m.id }, _count: true }),
    getMeetingCheckIn(session.user.id, m.id).catch(() => null),
    getCourseCenterAccess(params.id),
  ]);
  const cards = meetingCards({ centerCourse, adhoc: row?.adhoc ?? false });
  // Nhóm mặc định không có trang lớp: quay về trang điểm danh của nhóm chưa xếp lớp.
  const back = row?.section.isDefault
    ? { href: `/instructor/courses/${params.id}/diem-danh-chua-xep-lop`, label: await qrSectionLabel(row.section) }
    : { href: `/instructor/courses/${params.id}/sections/${params.sectionId}`, label: m.sectionName };
  const qrSessionId = row?.qrSessions[0]?.id;
  const count = (...st: string[]) => deliveries.filter((d) => st.includes(d.status)).reduce((n, d) => n + d._count, 0);
  return (
    <main>
      <Link
        href={back.href}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← {back.label}
      </Link>
      <h1 className="mt-3 text-h2">Điểm danh{row?.adhoc ? " · Buổi điểm danh" : m.seq ? ` · Buổi ${m.seq}` : ""}</h1>
      <p className="mt-1 text-sm text-muted">
        {formatVN(m.startsAt, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })} · {formatTime(m.startsAt)}–
        {formatTime(m.endsAt)}
        {m.room ? ` · Phòng ${m.room}` : ""}
      </p>
      {(m.status !== "cancelled" || qrSessionId) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {m.status !== "cancelled" && (
            <Link href={`/instructor/courses/${params.id}/sections/${params.sectionId}/qr?buoi=${m.id}`} className="btn-primary btn-sm">
              Điểm danh QR
            </Link>
          )}
          {qrSessionId && (
            <Link href={`/instructor/qr-attendance/${qrSessionId}`} className="btn-secondary btn-sm">
              Xem phiên QR
            </Link>
          )}
        </div>
      )}
      {cards.checkIn && checkIn && <TeacherCheckInCard initial={checkIn} />}
      {cards.close && row && (
        <MeetingCloseCard
          meetingId={m.id}
          sectionId={params.sectionId}
          courseId={params.id}
          initial={{
            startsAt: row.startsAt.toISOString(),
            closedAt: row.closedAt ? row.closedAt.toISOString() : null,
            cancelled: m.status === "cancelled",
            autoSend: row.section.autoSendSummary,
            summary: { sent: count("sent"), failed: count("failed"), skipped: count("skipped_optout", "skipped_no_email") },
          }}
        />
      )}
      <AttendanceClient meetingId={m.id} initial={view} />
    </main>
  );
}
