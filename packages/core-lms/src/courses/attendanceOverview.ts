/**
 * Tổng hợp điểm danh cả khoá: mỗi sinh viên một dòng, mỗi buổi một cột (CENTER.C2).
 * Hàm này chỉ đọc; sửa tay một ô đi qua `markAttendance` như trang buổi.
 * Thiết kế: docs/superpowers/specs/2026-12-05-tong-hop-diem-danh-design.md
 *
 * Mỗi lớp có lịch riêng nên chế độ "all" không có cột buổi; số liệu mỗi người luôn tính trên buổi của lớp mình.
 * Người quản khoá thấy mọi lớp; giảng viên chỉ dạy thấy lớp được xếp, không thấy nhóm chưa xếp lớp.
 */
import { prisma, type PrismaClient } from "@feedbackme/db";
import type { AttendanceStatusValue } from "@feedbackme/shared-types";
import { AttendanceError, attendanceStats, attendanceWindowState, countedMeetingsWhere, type AttendanceStats } from "./attendance";
import { CourseAuthzError } from "./authz";
import { finalizeDueQr } from "./qrAttendance/close";
import { qrSectionLabel } from "./qrAttendance/sectionLabel";
import { getTeachingScope, isAssignedToMeeting, isAssignedToSection, type TeachingScope } from "./teachingScope";

const COUNTED_ENROLLMENT = ["active", "completed"] as const;

export interface AttendanceQuizScore {
  correct: number;
  total: number;
}

export interface AttendanceOverviewRow extends AttendanceStats {
  userId: string;
  displayName: string;
  email: string;
  sectionId: string;
  sectionLabel: string;
  /** Thẳng hàng với `meetings`; rỗng ở chế độ "all". null = chưa đánh dấu. */
  cells: Array<AttendanceStatusValue | null>;
  /** Điểm quiz điểm danh, thẳng hàng với `cells`. null = không có bài đã đóng, hoặc người xem không được xem điểm buổi đó. */
  scores: Array<AttendanceQuizScore | null>;
}

/** Vì sao người xem không sửa được một cột: không được xếp dạy buổi, quá hạn sửa, hoặc chưa đến giờ. */
export type AttendanceEditLock = "not_assigned" | "closed" | "not_open";

export interface CourseAttendanceOverview {
  courseId: string;
  courseTitle: string;
  /** Các lớp người này được xem. */
  sections: Array<{ id: string; label: string }>;
  /** Id lớp đang xem, "all", hoặc null khi không có lớp nào. */
  selected: string | null;
  meetings: Array<{ id: string; sectionId: string; startsAt: string; lock: AttendanceEditLock | null }>;
  meetingCount: number;
  rows: AttendanceOverviewRow[];
}

/** Các lớp người này được xem số liệu học viên. Dùng chung cho tổng hợp điểm danh và kết quả luyện nghe. */
export async function viewableSections(actorUserId: string, courseId: string, db: PrismaClient) {
  const scope = await getTeachingScope(actorUserId, courseId, db);
  const course = await db.course.findUnique({ where: { id: courseId }, select: { title: true } });
  if (!course) throw new CourseAuthzError("not_found");
  if (!scope) throw new CourseAuthzError("forbidden");

  const all = await db.courseSection.findMany({
    where: { courseId },
    select: { id: true, name: true, isDefault: true, courseId: true, instructorId: true },
  });
  const allowed = await Promise.all(
    all.map(async (s) => {
      if (!s.isDefault) return scope === "manage" || (await isAssignedToSection(actorUserId, s, db));
      if (scope !== "manage") return false;
      // Nhóm mặc định chỉ hiện khi còn người hoặc đã có dữ liệu điểm danh.
      const [enrolled, data] = await Promise.all([
        db.enrollment.findFirst({ where: { sectionId: s.id, status: { in: [...COUNTED_ENROLLMENT] } }, select: { id: true } }),
        db.classMeeting.findFirst({ where: { sectionId: s.id, OR: [{ adhoc: true }, { attendance: { some: {} } }] }, select: { id: true } }),
      ]);
      return enrolled !== null || data !== null;
    }),
  );
  const sections = all
    .filter((_, i) => allowed[i])
    .sort((a, b) => Number(a.isDefault) - Number(b.isDefault) || a.name.localeCompare(b.name, "vi", { numeric: true }));
  return {
    scope,
    courseTitle: course.title,
    sections: await Promise.all(sections.map(async (s) => ({ id: s.id, label: await qrSectionLabel(s, db) }))),
  };
}

/** Cùng hai điều kiện `markAttendance` kiểm, theo cùng thứ tự: quyền dạy buổi rồi đến cửa sổ ghi. */
function editLock(
  actorUserId: string,
  scope: TeachingScope,
  meeting: Parameters<typeof isAssignedToMeeting>[1] & { startsAt: Date; endsAt: Date },
  now: Date,
): AttendanceEditLock | null {
  if (scope !== "manage" && !isAssignedToMeeting(actorUserId, meeting)) return "not_assigned";
  const state = attendanceWindowState(meeting, now);
  return state === "open" ? null : state;
}

/**
 * Điểm quiz của từng người ở từng buổi, khoá `buổi:người`. Chọn lượt như màn theo dõi quiz: lượt đạt gần nhất,
 * không có thì lượt đã đóng gần nhất.
 */
async function quizScores(meetingIds: string[], db: PrismaClient): Promise<Map<string, AttendanceQuizScore>> {
  const attempts = await db.qrAttendanceAttempt.findMany({
    where: { closedAt: { not: null }, session: { meetingId: { in: meetingIds } } },
    orderBy: { startedAt: "asc" },
    select: { userId: true, passed: true, correctCount: true, questionIds: true, session: { select: { meetingId: true } } },
  });
  const chosen = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) {
    const key = `${a.session.meetingId}:${a.userId}`;
    if (a.passed || !chosen.get(key)?.passed) chosen.set(key, a);
  }
  return new Map([...chosen].map(([key, a]) => [key, { correct: a.correctCount ?? 0, total: (a.questionIds as string[]).length }]));
}

export async function getCourseAttendanceOverview(
  actorUserId: string,
  courseId: string,
  rawSection: string | undefined,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<CourseAttendanceOverview> {
  const { scope, courseTitle, sections } = await viewableSections(actorUserId, courseId, db);
  const asked = rawSection && rawSection !== "all" ? rawSection : null;
  if (asked && !sections.some((s) => s.id === asked)) throw new AttendanceError("section_not_found");
  const selected = sections.length === 0 ? null : (asked ?? (rawSection === "all" && sections.length > 1 ? "all" : sections[0]!.id));
  const shown = selected === "all" ? sections : sections.filter((s) => s.id === selected);
  const sectionIds = shown.map((s) => s.id);

  // Bài làm điểm danh QR đã hết giờ phải được chốt trước khi đọc bảng điểm danh.
  const running = await db.qrAttendanceSession.findMany({
    where: { endedAt: null, meeting: { sectionId: { in: sectionIds } } },
    select: { id: true },
  });
  for (const s of running) await finalizeDueQr({ sessionId: s.id }, db, now);

  const [meetings, enrolled] = await Promise.all([
    db.classMeeting.findMany({
      where: { sectionId: { in: sectionIds }, ...countedMeetingsWhere(now) },
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
      select: { id: true, sectionId: true, startsAt: true, endsAt: true, plannedTeacherId: true, section: { select: { instructorId: true } } },
    }),
    db.enrollment.findMany({
      where: { sectionId: { in: sectionIds }, status: { in: [...COUNTED_ENROLLMENT] } },
      select: { sectionId: true, user: { select: { id: true, displayName: true, email: true } } },
    }),
  ]);
  const marks = await db.studentAttendance.findMany({
    where: { meetingId: { in: meetings.map((m) => m.id) } },
    select: { meetingId: true, userId: true, status: true },
  });
  const statusOf = new Map(marks.map((r) => [`${r.meetingId}:${r.userId}`, r.status]));
  const locks = new Map(meetings.map((m) => [m.id, editLock(actorUserId, scope, m, now)]));
  // Điểm quiz chỉ cho người được dạy buổi đó xem, đúng quyền của màn theo dõi quiz.
  const scoreOf = selected === "all" ? new Map<string, AttendanceQuizScore>() : await quizScores(meetings.filter((m) => locks.get(m.id) !== "not_assigned").map((m) => m.id), db);
  const labelOf = new Map(shown.map((s) => [s.id, s.label]));

  const rows = enrolled
    .map(({ sectionId, user }): AttendanceOverviewRow => {
      const keys = meetings.filter((m) => m.sectionId === sectionId).map((m) => `${m.id}:${user.id}`);
      const statuses = keys.map((k) => statusOf.get(k) ?? null);
      return {
        userId: user.id,
        displayName: user.displayName,
        email: user.email,
        sectionId: sectionId!,
        sectionLabel: labelOf.get(sectionId!)!,
        cells: selected === "all" ? [] : statuses,
        scores: selected === "all" ? [] : keys.map((k) => scoreOf.get(k) ?? null),
        ...attendanceStats(statuses),
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "vi"));

  return {
    courseId,
    courseTitle,
    sections,
    selected,
    meetings:
      selected === "all"
        ? []
        : meetings.map((m) => ({ id: m.id, sectionId: m.sectionId, startsAt: m.startsAt.toISOString(), lock: locks.get(m.id) ?? null })),
    meetingCount: meetings.length,
    rows,
  };
}
