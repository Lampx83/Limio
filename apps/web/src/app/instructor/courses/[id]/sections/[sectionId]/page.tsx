import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getSectionRoster,
  getClassSchedule,
  getCoursePlan,
  getTeachingScope,
  canGradeCourse,
  assertCanViewSection,
  getSectionAttendanceSummary,
  getSectionGoal,
  listCourseInstructors,
  listSectionAttendedMeetings,
  CourseAuthzError,
  CourseError,
} from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import SectionRosterClient from "./SectionRosterClient";
import SectionScheduleClient from "./SectionScheduleClient";
import SectionAttendanceSummary from "./SectionAttendanceSummary";
import AttendedMeetings from "./AttendedMeetings";
import PackUpdateBanner from "./PackUpdateBanner";
import SectionGoalsCard from "./SectionGoalsCard";
import SectionTabs from "./SectionTabs";
import { resolveSectionTab } from "@/lib/sectionTabs";
import { loadLearnerGoalProgress } from "@/lib/goalProgress";
import { getCourseCenterAccess } from "@/lib/centerAccess";
import { qrClassBlocks } from "@/lib/qrClassBlocks";

export const dynamic = "force-dynamic";

export default async function SectionRosterPage(
  props: {
    params: Promise<{ id: string; sectionId: string }>;
    searchParams: Promise<{ tab?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(
      `/signin?callbackUrl=/instructor/courses/${params.id}/sections/${params.sectionId}`,
    );
  }
  const userId = session.user.id;

  let roster;
  try {
    roster = await getSectionRoster(userId, params.sectionId);
  } catch (e) {
    if (e instanceof CourseError && e.code === "section_not_found") notFound();
    if (e instanceof CourseAuthzError) {
      if (e.code === "not_found") notFound();
      redirect(`/instructor/courses/${params.id}?tab=sections`);
    }
    throw e;
  }

  if (roster.section.courseId !== params.id) notFound();

  // Người chỉ dạy (giảng viên trung tâm) chỉ vào lớp được xếp cho mình, và ở đây chỉ để xem.
  const scope = await getTeachingScope(userId, params.id);
  const canManage = scope === "manage";
  // Quản trị trường xếp lớp mà không có tên trong khoá: không vào được trang khoá nên quay về trang "Lớp và giáo viên" của họ.
  const backHref = !canManage ? "/instructor/lich-day" : (await canGradeCourse(userId, params.id)) ? `/instructor/courses/${params.id}?tab=sections` : `/org-admin/lop-hoc?khoa=${params.id}`;
  if (!canManage) {
    const sectionRow = await prisma.courseSection.findUnique({ where: { id: params.sectionId }, select: { instructorId: true } });
    try {
      await assertCanViewSection(userId, { id: params.sectionId, courseId: params.id, instructorId: sectionRow?.instructorId ?? null });
    } catch (e) {
      if (e instanceof CourseAuthzError) redirect("/instructor/dashboard");
      throw e;
    }
  }

  // Tính năng trung tâm (lịch dạy, chuyên cần, giáo trình) chỉ hiện khi khoá thuộc tổ chức loại trung tâm (hoặc đã có lịch); không thì trang lớp
  // chỉ còn danh sách học viên như trước và không tốn thêm truy vấn.
  const centerEnabled = await getCourseCenterAccess(params.id);
  // Hai tab khi dùng tính năng trung tâm: "Lịch dạy" (đặt lịch, các buổi) và "Học viên" (chuyên cần, mục tiêu, danh sách).
  // Mỗi tab chỉ tải dữ liệu của chính nó. Không dùng trung tâm: chỉ có danh sách học viên như trước.
  const tab = resolveSectionTab(searchParams.tab, centerEnabled);
  const showSchedule = centerEnabled && tab === "lich-day";
  const showStudents = tab === "hoc-vien";
  const [schedule, instructors, coursePlan] = showSchedule
    ? await Promise.all([getClassSchedule(userId, params.sectionId), listCourseInstructors(params.id), getCoursePlan(userId, params.id)])
    : [null, [], null];
  // CENTER J — cây chương và bài của khoá để chọn bài đưa vào kế hoạch từng buổi (chỉ người quản khoá soạn kế hoạch).
  const courseTree =
    showSchedule && canManage
      ? (
          await prisma.module.findMany({
            where: { courseId: params.id },
            orderBy: { orderIndex: "asc" },
            select: { id: true, title: true, isHidden: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true, isHidden: true } } },
          })
        ).map((m) => ({ id: m.id, title: m.title, lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, hidden: l.isHidden || m.isHidden })) }))
      : [];
  // Lớp ngoài trung tâm chỉ hiện chuyên cần và danh sách buổi khi đã có dữ liệu điểm danh.
  const attendedMeetings = centerEnabled ? [] : await listSectionAttendedMeetings(userId, params.sectionId);
  const blocks = qrClassBlocks({ centerEnabled, hasAttendanceData: attendedMeetings.length > 0, tab });
  const attendance = blocks.summary ? await getSectionAttendanceSummary(userId, params.sectionId) : null;
  const [sectionGoal, goalRows] =
    centerEnabled && showStudents
      ? await Promise.all([getSectionGoal(userId, params.sectionId), loadLearnerGoalProgress(userId, params.sectionId)])
      : [null, []];
  const teachers = instructors.map((i) => ({ id: i.userId, name: i.displayName }));
  const autoSendSummary = showSchedule
    ? ((await prisma.courseSection.findUnique({ where: { id: params.sectionId }, select: { autoSendSummary: true } }))?.autoSendSummary ?? true)
    : true;

  return (
    <main>
      <Link
        href={backHref}
        className="text-sm font-medium text-lime-700 hover:text-lime-800 hover:underline dark:text-lime-400 dark:hover:text-lime-300"
      >
        ← {canManage ? roster.section.courseTitle : "Lịch dạy"}
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{roster.section.name}</h1>
        <Link href={`/instructor/courses/${params.id}/sections/${params.sectionId}/qr`} className="btn-primary">
          Điểm danh QR
        </Link>
      </div>
      {roster.section.description && (
        <p className="mt-1 text-sm text-faint">{roster.section.description}</p>
      )}
      {centerEnabled && <SectionTabs courseId={params.id} sectionId={params.sectionId} active={tab} />}
      {canManage && coursePlan?.pack?.hasUpdate && (
        <PackUpdateBanner
          courseId={params.id}
          packTitle={coursePlan.pack.title}
          copiedVersion={coursePlan.pack.copiedVersion}
          currentVersion={coursePlan.pack.currentVersion}
        />
      )}
      {schedule && <SectionScheduleClient courseId={params.id} sectionId={params.sectionId} initial={schedule} teachers={teachers} canManage={canManage} viewerId={userId} autoSendSummary={autoSendSummary} courseTree={courseTree} />}
      {attendance && (
        <SectionAttendanceSummary summary={attendance} overviewHref={`/instructor/courses/${params.id}/diem-danh?lop=${params.sectionId}`} />
      )}
      {blocks.meetingList && <AttendedMeetings courseId={params.id} sectionId={params.sectionId} meetings={attendedMeetings} />}
      {centerEnabled && showStudents && (
        <SectionGoalsCard
          sectionId={params.sectionId}
          courseId={params.id}
          canManage={canManage}
          sectionGoal={sectionGoal}
          rows={JSON.parse(JSON.stringify(goalRows))}
        />
      )}
      {showStudents && (
        <SectionRosterClient
          courseId={params.id}
          sectionId={params.sectionId}
          initial={roster}
        />
      )}
    </main>
  );
}
