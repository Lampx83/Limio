/**
 * Đóng lượt làm, ghi vào bảng điểm danh và kết thúc phiên. Mỗi lượt và mỗi phiên chỉ đóng được một lần
 * (cập nhật có điều kiện), nên cron, lượt đọc và nút bấm chạy chồng nhau cũng không ghi hai lần.
 */
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import type { DbClient } from "../../auth/tokens";
import { emitEvent } from "../../learning/events";
import { emitAttendanceMarked } from "../attendance";
import { QR_LATE_AFTER_MIN, QR_SUBMIT_GRACE_MS, QR_TICKET_TTL_MS } from "./constants";
import { qrPhase } from "./phase";
import { countCorrect, type QrQuestion, type QrSettings } from "./questions";

/** `submittedAt = null` là "Chưa nộp". `auto` = máy chủ chốt thay sinh viên. */
export type QrCloseMode = { submittedAt: Date; auto: boolean } | { submittedAt: null };

export interface QrAttemptResult {
  passed: boolean;
  correctCount: number;
  total: number;
}

/** Cách đóng một lượt không được sinh viên nộp: bắt quét lại thì là chưa nộp, không thì chốt bằng bài đã lưu. */
export function forcedCloseMode(settings: unknown, submittedAt: Date): QrCloseMode {
  return (settings as QrSettings).requireRescan ? { submittedAt: null } : { submittedAt, auto: true };
}

/** Phải gọi trong transaction. Trả null nếu lượt đã được đóng trước đó. */
export async function closeQrAttempt(tx: DbClient, attemptId: string, mode: QrCloseMode, now: Date): Promise<QrAttemptResult | null> {
  const claimed = await tx.qrAttendanceAttempt.updateMany({
    where: { id: attemptId, closedAt: null },
    data: { closedAt: now, submittedAt: mode.submittedAt, autoSubmitted: mode.submittedAt !== null && mode.auto },
  });
  if (claimed.count === 0) return null;
  // Đọc SAU khi giữ khoá hàng: câu trả lời lưu sát lúc đóng đã nằm trong bản đọc này.
  const a = await tx.qrAttendanceAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: { session: { include: { meeting: { include: { section: { select: { courseId: true } } } } } } },
  });
  const ids = a.questionIds as string[];
  const settings = a.session.settings as unknown as QrSettings;
  const correctCount = countCorrect(a.session.questions as unknown as QrQuestion[], ids, a.answers as Record<string, unknown>);
  const passed = mode.submittedAt !== null && correctCount >= settings.minCorrect;
  await tx.qrAttendanceAttempt.update({ where: { id: attemptId }, data: { correctCount, passed } });

  const { meeting } = a.session;
  const courseId = meeting.section.courseId;
  if (mode.submittedAt !== null) {
    await emitEvent(
      a.userId,
      LearningEventType.AttendanceQrAttemptSubmitted,
      { sessionId: a.sessionId, meetingId: meeting.id, sectionId: meeting.sectionId, courseId, attemptId, correctCount, total: ids.length, passed, auto: mode.auto },
      { courseId, eventKey: `${LearningEventType.AttendanceQrAttemptSubmitted}:${attemptId}` },
      tx,
    );
  }
  if (passed && meeting.status !== "cancelled") {
    await recordQrAttendance(tx, {
      meeting: { id: meeting.id, sectionId: meeting.sectionId, courseId, startsAt: meeting.startsAt },
      userId: a.userId,
      startedAt: a.startedAt,
      openedById: a.session.openedById,
      now,
    });
  }
  return { passed, correctCount, total: ids.length };
}

/** Chưa có dòng thì tạo; dòng ghi bằng nút "Ghi vắng" thì đổi; dòng khác (giảng viên tự đặt) giữ nguyên. */
async function recordQrAttendance(
  tx: DbClient,
  input: {
    meeting: { id: string; sectionId: string; courseId: string; startsAt: Date };
    userId: string;
    startedAt: Date;
    openedById: string | null;
    now: Date;
  },
) {
  const { meeting, userId, startedAt, openedById, now } = input;
  // Mốc tính muộn: giờ bắt đầu buổi, hoặc lúc mở mã đầu tiên nếu giảng viên mở trễ.
  const first = await tx.qrAttendanceSession.findFirst({ where: { meetingId: meeting.id }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  const anchor = Math.max(meeting.startsAt.getTime(), first?.createdAt.getTime() ?? 0);
  const status = startedAt.getTime() > anchor + QR_LATE_AFTER_MIN * 60_000 ? "late" : "present";
  const data = { status, method: "qr", markedById: openedById, markedAt: now } as const;

  const created = await tx.studentAttendance.createMany({ data: [{ meetingId: meeting.id, userId, ...data }], skipDuplicates: true });
  let previous: "present" | "absent" | "late" | "excused" | null = null;
  if (created.count === 0) {
    const old = await tx.studentAttendance.findUnique({ where: { meetingId_userId: { meetingId: meeting.id, userId } } });
    if (!old || old.method !== "bulk_absent") return;
    const changed = await tx.studentAttendance.updateMany({ where: { id: old.id, method: "bulk_absent" }, data });
    if (changed.count === 0) return;
    previous = old.status;
  }
  await emitAttendanceMarked(tx, openedById ?? userId, meeting, userId, status, previous, "qr");
}

// ── Kết thúc phiên ───────────────────────────────────────────────────────

/** Giành quyền kết thúc phiên; false nếu đã kết thúc. */
export async function claimQrEnd(tx: DbClient, sessionId: string, endedAt: Date, manual: boolean): Promise<boolean> {
  const r = await tx.qrAttendanceSession.updateMany({ where: { id: sessionId, endedAt: null }, data: { endedAt, endedManually: manual } });
  return r.count === 1;
}

/** Event kết thúc phiên, gọi sau khi mọi lượt cần đóng đã đóng. Chủ thể là giảng viên bấm nút, hoặc người mở phiên. */
export async function emitQrEnded(tx: DbClient, sessionId: string, manual: boolean, actorUserId?: string) {
  const s = await tx.qrAttendanceSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { meeting: { select: { id: true, sectionId: true, section: { select: { courseId: true } } } }, attempts: { select: { passed: true } } },
  });
  const subject = actorUserId ?? s.openedById;
  if (!subject) return; // người mở đã xoá tài khoản
  const courseId = s.meeting.section.courseId;
  await emitEvent(
    subject,
    LearningEventType.AttendanceQrEnded,
    {
      sessionId,
      meetingId: s.meeting.id,
      sectionId: s.meeting.sectionId,
      courseId,
      manual,
      attempts: s.attempts.length,
      passed: s.attempts.filter((a) => a.passed).length,
    },
    { courseId, eventKey: `${LearningEventType.AttendanceQrEnded}:${sessionId}` },
    tx,
  );
}

/** Chốt mọi lượt quá hạn và kết thúc mọi phiên đã hết việc. Gọi được bất cứ lúc nào (idempotent). */
export async function finalizeDueQr(
  filter: { meetingId?: string; sessionId?: string },
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ closedAttempts: number; endedSessions: number }> {
  const scope = {
    ...(filter.sessionId ? { id: filter.sessionId } : {}),
    ...(filter.meetingId ? { meetingId: filter.meetingId } : {}),
  };
  const due = await db.qrAttendanceAttempt.findMany({
    where: { closedAt: null, deadlineAt: { lt: new Date(now.getTime() - QR_SUBMIT_GRACE_MS) }, session: scope },
    select: { id: true, deadlineAt: true, session: { select: { settings: true } } },
  });
  let closedAttempts = 0;
  for (const a of due) {
    const r = await db.$transaction((tx) => closeQrAttempt(tx, a.id, forcedCloseMode(a.session.settings, a.deadlineAt), now));
    if (r) closedAttempts++;
  }

  const idle = await db.qrAttendanceSession.findMany({
    where: { ...scope, endedAt: null, intakeClosesAt: { lt: new Date(now.getTime() - QR_TICKET_TTL_MS) } },
    select: { id: true, intakeClosesAt: true, endedAt: true, attempts: { select: { deadlineAt: true, closedAt: true } } },
  });
  let endedSessions = 0;
  for (const s of idle) {
    if (qrPhase(s, s.attempts.filter((a) => !a.closedAt).map((a) => a.deadlineAt), now) !== "ended") continue;
    // Ghi đúng lúc phiên tự hết việc, không phải lúc mới có người ngó tới.
    const finished = Math.max(s.intakeClosesAt.getTime() + QR_TICKET_TTL_MS, ...s.attempts.map((a) => a.deadlineAt.getTime() + QR_SUBMIT_GRACE_MS));
    const ended = await db.$transaction(async (tx) => {
      if (!(await claimQrEnd(tx, s.id, new Date(Math.min(finished, now.getTime())), false))) return false;
      await emitQrEnded(tx, s.id, false);
      return true;
    });
    if (ended) endedSessions++;
  }
  return { closedAttempts, endedSessions };
}
