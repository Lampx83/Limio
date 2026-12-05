/**
 * Màn theo dõi, ghi vắng và dữ liệu trang lớp của điểm danh QR (CENTER.C2-QR).
 */
import { z } from "zod";
import { prisma, type PrismaClient } from "@feedbackme/db";
import type { AttendanceStatusValue } from "@feedbackme/shared-types";
import type { DbClient } from "../../auth/tokens";
import { assertAttendanceWritable, emitAttendanceMarked } from "../attendance";
import { assertCanTeachMeeting, getTeachingScope } from "../teachingScope";
import { finalizeDueQr } from "./close";
import { QrAttendanceError } from "./errors";
import { computeQrFlags, type QrFlag } from "./flags";
import { qrPhase, type QrPhase } from "./phase";
import type { QrSettings } from "./questions";
import { qrSectionLabel } from "./sectionLabel";
import { assertQrSection, loadQrSection, loadTeacherQrSession } from "./sessions";

const COUNTED_ENROLLMENT = ["active", "completed"] as const;

export interface QrMonitorRow {
  userId: string;
  displayName: string;
  status: AttendanceStatusValue | null;
  correctCount: number | null;
  total: number | null;
  flags: QrFlag[];
  conflict: boolean;
}

export interface QrMonitorView {
  session: {
    id: string;
    meetingId: string;
    sectionId: string;
    courseId: string;
    sectionLabel: string;
    meetingStartsAt: string;
    phase: QrPhase;
    intakeRemainingMs: number;
    settings: QrSettings;
  };
  groups: { present: QrMonitorRow[]; working: QrMonitorRow[]; failed: QrMonitorRow[]; notScanned: QrMonitorRow[] };
  unmarked: Array<{ userId: string; displayName: string }>;
  canMarkAbsent: boolean;
}

const byName = (a: { displayName: string }, b: { displayName: string }) => a.displayName.localeCompare(b.displayName, "vi");

const isPresent = (status: string | null) => status === "present" || status === "late";

function rosterOf(sectionId: string, db: DbClient) {
  return db.enrollment.findMany({
    where: { sectionId, status: { in: [...COUNTED_ENROLLMENT] } },
    select: { userId: true, enrolledAt: true, user: { select: { displayName: true } } },
  });
}

/** Người trong lớp chưa có dòng nào ở buổi, và đã ghi danh trước khi phiên cuối kết thúc. */
async function listUnmarked(meetingId: string, sectionId: string, db: DbClient): Promise<Array<{ userId: string; displayName: string }>> {
  const last = await db.qrAttendanceSession.findFirst({
    where: { meetingId, endedAt: { not: null } },
    orderBy: { endedAt: "desc" },
    select: { endedAt: true },
  });
  if (!last) return [];
  const [roster, rows] = await Promise.all([
    rosterOf(sectionId, db),
    db.studentAttendance.findMany({ where: { meetingId }, select: { userId: true } }),
  ]);
  const marked = new Set(rows.map((r) => r.userId));
  return roster
    .filter((e) => !marked.has(e.userId) && e.enrolledAt <= last.endedAt!)
    .map((e) => ({ userId: e.userId, displayName: e.user.displayName }))
    .sort(byName);
}

export async function getQrMonitor(
  actorUserId: string,
  sessionId: string,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<QrMonitorView> {
  const { meetingId } = await loadTeacherQrSession(actorUserId, sessionId, db);
  await finalizeDueQr({ meetingId }, db, now);
  const s = await loadTeacherQrSession(actorUserId, sessionId, db);
  const { meeting } = s;

  const [roster, rows, attempts, sessions, flags] = await Promise.all([
    rosterOf(meeting.sectionId, db),
    db.studentAttendance.findMany({ where: { meetingId }, select: { userId: true, status: true, user: { select: { displayName: true } } } }),
    db.qrAttendanceAttempt.findMany({
      where: { session: { meetingId } },
      orderBy: { startedAt: "asc" },
      select: { userId: true, closedAt: true, passed: true, correctCount: true, questionIds: true, user: { select: { displayName: true } } },
    }),
    db.qrAttendanceSession.findMany({ where: { meetingId }, select: { endedAt: true } }),
    computeQrFlags(meetingId, db),
  ]);

  // Người đã làm hoặc đã được ghi có mặt rồi chuyển lớp vẫn hiện ở buổi này.
  const names = new Map<string, string>(roster.map((e) => [e.userId, e.user.displayName]));
  for (const a of attempts) names.set(a.userId, a.user.displayName);
  for (const r of rows) if (isPresent(r.status)) names.set(r.userId, r.user.displayName);
  const statusOf = new Map(rows.map((r) => [r.userId, r.status]));

  const groups: QrMonitorView["groups"] = { present: [], working: [], failed: [], notScanned: [] };
  for (const [userId, displayName] of names) {
    const mine = attempts.filter((a) => a.userId === userId);
    const status = statusOf.get(userId) ?? null;
    const open = mine.find((a) => !a.closedAt);
    const closed = mine.filter((a) => a.closedAt);
    const passed = closed.filter((a) => a.passed).at(-1);
    const present = isPresent(status);
    const shown = !present && open ? open : (passed ?? closed.at(-1));
    const row: QrMonitorRow = {
      userId,
      displayName,
      status,
      correctCount: shown?.closedAt ? shown.correctCount : null,
      total: shown ? (shown.questionIds as string[]).length : null,
      flags: flags.get(userId) ?? [],
      conflict: !present && !open && !!passed,
    };
    groups[present ? "present" : open ? "working" : closed.length > 0 ? "failed" : "notScanned"].push(row);
  }
  for (const list of Object.values(groups)) list.sort(byName);

  const unmarked = await listUnmarked(meetingId, meeting.sectionId, db);
  let canMarkAbsent = sessions.some((x) => x.endedAt) && sessions.every((x) => x.endedAt);
  if (canMarkAbsent) {
    try {
      assertAttendanceWritable(meeting, now);
    } catch {
      canMarkAbsent = false;
    }
  }
  const phase = meeting.status === "cancelled" ? "ended" : qrPhase(s, s.attempts.map((a) => a.deadlineAt), now);
  return {
    session: {
      id: s.id,
      meetingId,
      sectionId: meeting.sectionId,
      courseId: meeting.section.courseId,
      sectionLabel: await qrSectionLabel(meeting.section, db),
      meetingStartsAt: meeting.startsAt.toISOString(),
      phase,
      intakeRemainingMs: phase === "ended" ? 0 : Math.max(0, s.intakeClosesAt.getTime() - now.getTime()),
      settings: s.settings as unknown as QrSettings,
    },
    groups,
    unmarked,
    canMarkAbsent,
  };
}

const MarkAbsentInput = z.object({ userIds: z.array(z.string().min(1)).max(2_000) });

/**
 * Ghi "Vắng" cho đúng những người giảng viên đã thấy tên và xác nhận, trong số người còn chưa có dòng.
 * Không bao giờ đè dòng đã có.
 */
export async function markRemainingAbsent(
  actorUserId: string,
  meetingId: string,
  raw: unknown,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ marked: number }> {
  const meeting = await db.classMeeting.findUnique({
    where: { id: meetingId },
    include: { section: { select: { courseId: true, instructorId: true } } },
  });
  if (!meeting) throw new QrAttendanceError("meeting_not_found");
  await assertCanTeachMeeting(actorUserId, meeting, db);
  const parsed = MarkAbsentInput.safeParse(raw);
  if (!parsed.success) throw new QrAttendanceError("validation_failed", parsed.error.flatten());

  await finalizeDueQr({ meetingId }, db, now);
  const sessions = await db.qrAttendanceSession.findMany({ where: { meetingId }, select: { endedAt: true } });
  if (sessions.some((x) => !x.endedAt)) throw new QrAttendanceError("session_running");
  if (sessions.length === 0) throw new QrAttendanceError("no_ended_session");
  assertAttendanceWritable(meeting, now);

  const wanted = new Set(parsed.data.userIds);
  const targets = (await listUnmarked(meetingId, meeting.sectionId, db)).filter((u) => wanted.has(u.userId));
  const ref = { id: meeting.id, sectionId: meeting.sectionId, courseId: meeting.section.courseId };
  return db.$transaction(
    async (tx) => {
      let marked = 0;
      for (const { userId } of targets) {
        const r = await tx.studentAttendance.createMany({
          data: [{ meetingId, userId, status: "absent", method: "bulk_absent", markedById: actorUserId, markedAt: now }],
          skipDuplicates: true,
        });
        if (r.count === 0) continue;
        await emitAttendanceMarked(tx, actorUserId, ref, userId, "absent", null, "bulk_absent");
        marked++;
      }
      return { marked };
    },
    { timeout: 30_000 },
  );
}

export interface QrAttendedMeeting {
  id: string;
  startsAt: string;
  adhoc: boolean;
  seq: number | null;
  marked: number;
  lastQrSessionId: string | null;
}

/** Buổi tự tạo, hoặc buổi đã có dòng điểm danh, mới nhất trước. */
export async function listSectionAttendedMeetings(actorUserId: string, sectionId: string, db: PrismaClient = prisma): Promise<QrAttendedMeeting[]> {
  const section = await loadQrSection(sectionId, db);
  await assertQrSection(actorUserId, section, db);
  const rows = await db.classMeeting.findMany({
    where: { sectionId, OR: [{ adhoc: true }, { attendance: { some: {} } }] },
    orderBy: { startsAt: "desc" },
    select: {
      id: true,
      startsAt: true,
      adhoc: true,
      seq: true,
      _count: { select: { attendance: true } },
      qrSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true } },
    },
  });
  return rows.map((m) => ({
    id: m.id,
    startsAt: m.startsAt.toISOString(),
    adhoc: m.adhoc,
    seq: m.seq,
    marked: m._count.attendance,
    lastQrSessionId: m.qrSessions[0]?.id ?? null,
  }));
}

export interface QrUnassignedEntry {
  sectionId: string;
  unassigned: number;
  hasData: boolean;
  hasOtherSections: boolean;
}

/** Lối vào điểm danh của nhóm chưa xếp lớp: chỉ người quản khoá, và chỉ khi còn người hoặc đã có dữ liệu. */
export async function getUnassignedAttendanceEntry(actorUserId: string, courseId: string, db: PrismaClient = prisma): Promise<QrUnassignedEntry | null> {
  if ((await getTeachingScope(actorUserId, courseId, db)) !== "manage") return null;
  const section = await db.courseSection.findFirst({ where: { courseId, isDefault: true }, select: { id: true } });
  if (!section) return null;
  const [unassigned, data, others] = await Promise.all([
    db.enrollment.count({ where: { sectionId: section.id, status: { in: [...COUNTED_ENROLLMENT] } } }),
    db.classMeeting.findFirst({ where: { sectionId: section.id, OR: [{ adhoc: true }, { attendance: { some: {} } }] }, select: { id: true } }),
    db.courseSection.count({ where: { courseId, isDefault: false } }),
  ]);
  if (unassigned === 0 && !data) return null;
  return { sectionId: section.id, unassigned, hasData: data !== null, hasOtherSections: others > 0 };
}
