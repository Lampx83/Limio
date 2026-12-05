/**
 * Phiên điểm danh QR phía giảng viên (CENTER.C2-QR): chuẩn bị, mở, thêm giờ, màn chiếu.
 *
 * Quyền: lớp thường theo quyền xem lớp rồi quyền dạy buổi; nhóm chưa xếp lớp (lớp mặc định) chỉ người quản khoá.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import type { DbClient } from "../../auth/tokens";
import { emitEvent } from "../../learning/events";
import { ATTENDANCE_OPEN_BEFORE_MIN } from "../attendance";
import { assertCanManageCourse, assertCanTeachMeeting, assertCanViewSection, getTeachingScope, isAssignedToMeeting, type TeachingScope } from "../teachingScope";
import { claimQrEnd, closeQrAttempt, emitQrEnded, finalizeDueQr, forcedCloseMode } from "./close";
import { qrSlot, qrSlotRemainingMs, signQrCode } from "./code";
import { QR_ADHOC_DURATION_MIN, QR_EXTEND_SEC, QR_MAX_QUESTIONS, QR_QUESTION_TYPES } from "./constants";
import { QrAttendanceError } from "./errors";
import { computeQrFlags } from "./flags";
import { qrPhase, type QrPhase } from "./phase";
import { buildQuickQuestion, resolveQrSettings, type QrQuestion } from "./questions";
import { listLessonQuizzes, loadLessonQuizQuestions, snapshotQuizQuestions, type QrQuizSummary } from "./quizSource";
import { qrSectionLabel } from "./sectionLabel";

export { qrPhase, qrSectionLabel, type QrPhase };

const COUNTED_ENROLLMENT = ["active", "completed"] as const;
const PRESENT_STATUSES = ["present", "late"] as const;
const BANK_LIST_LIMIT = 200;

// ── Lớp, quyền, buổi ─────────────────────────────────────────────────────

const SECTION_SELECT = {
  id: true,
  name: true,
  isDefault: true,
  courseId: true,
  instructorId: true,
  course: { select: { title: true } },
} as const;

type QrSection = Prisma.CourseSectionGetPayload<{ select: typeof SECTION_SELECT }>;

export async function loadQrSection(sectionId: string, db: DbClient): Promise<QrSection> {
  const section = await db.courseSection.findUnique({ where: { id: sectionId }, select: SECTION_SELECT });
  if (!section) throw new QrAttendanceError("section_not_found");
  return section;
}

export async function assertQrSection(actorUserId: string, section: QrSection, db: DbClient): Promise<TeachingScope> {
  if (section.isDefault) await assertCanManageCourse(actorUserId, section.courseId, db);
  else await assertCanViewSection(actorUserId, section, db);
  return getTeachingScope(actorUserId, section.courseId, db);
}

type CandidateMeeting = { id: string; seq: number | null; startsAt: Date; endsAt: Date; adhoc: boolean; plannedTeacherId: string | null };

type MeetingChoice = { kind: "meetings"; meetings: CandidateMeeting[] } | { kind: "adhoc"; scheduled: boolean };

/** Buổi dùng được lúc này; không có thì tự tạo một buổi điểm danh riêng. `scheduled`: lớp đã đặt lịch, để màn mở phiên cảnh báo. */
async function chooseMeeting(actorUserId: string, section: QrSection, scope: TeachingScope, db: DbClient, now: Date): Promise<MeetingChoice> {
  const rows = await db.classMeeting.findMany({
    where: {
      sectionId: section.id,
      status: { not: "cancelled" },
      startsAt: { lte: new Date(now.getTime() + ATTENDANCE_OPEN_BEFORE_MIN * 60_000) },
      endsAt: { gte: now },
    },
    orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
    select: { id: true, seq: true, startsAt: true, endsAt: true, adhoc: true, plannedTeacherId: true },
  });
  const meetings = rows.filter((m) => scope === "manage" || isAssignedToMeeting(actorUserId, { plannedTeacherId: m.plannedTeacherId, section }));
  if (meetings.length > 0) return { kind: "meetings", meetings };
  if (scope !== "manage" && section.instructorId !== actorUserId) throw new QrAttendanceError("adhoc_not_allowed");
  const schedule = await db.classSchedule.findUnique({ where: { sectionId: section.id }, select: { id: true } });
  return { kind: "adhoc", scheduled: schedule !== null };
}

// ── Ngân hàng câu hỏi ────────────────────────────────────────────────────

/** Ngân hàng của mình, cộng ngân hàng chung của đúng khoá này nếu mình có tên trong khoá. */
async function usableBankWhere(actorUserId: string, courseId: string, db: DbClient): Promise<Prisma.QuestionBankWhereInput> {
  const member = await db.courseInstructor.findUnique({ where: { courseId_userId: { courseId, userId: actorUserId } }, select: { userId: true } });
  return { OR: [{ ownerUserId: actorUserId }, ...(member ? [{ courseId, visibility: "course" as const }] : [])] };
}

const USABLE_QUESTION: Prisma.BankQuestionWhereInput = { status: { not: "archived" }, type: { in: [...QR_QUESTION_TYPES] } };

export async function listQrBankQuestions(
  actorUserId: string,
  sectionId: string,
  bankId: string,
  q?: string,
  db: PrismaClient = prisma,
): Promise<Array<{ id: string; type: string; prompt: string }>> {
  const section = await loadQrSection(sectionId, db);
  await assertQrSection(actorUserId, section, db);
  const bank = await db.questionBank.findFirst({
    where: { AND: [{ id: bankId }, await usableBankWhere(actorUserId, section.courseId, db)] },
    select: { id: true },
  });
  if (!bank) throw new QrAttendanceError("bank_not_found");
  const search = q?.trim();
  return db.bankQuestion.findMany({
    where: { bankId, ...USABLE_QUESTION, ...(search ? { prompt: { contains: search, mode: "insensitive" } } : {}) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: BANK_LIST_LIMIT,
    select: { id: true, type: true, prompt: true },
  });
}

/** Chụp câu từ ngân hàng theo đúng thứ tự chọn. */
async function snapshotBankQuestions(actorUserId: string, courseId: string, ids: string[], db: DbClient): Promise<QrQuestion[]> {
  if (ids.length === 0) return [];
  const rows = await db.bankQuestion.findMany({
    where: { id: { in: ids }, bank: await usableBankWhere(actorUserId, courseId, db) },
    select: { id: true, type: true, prompt: true, config: true, points: true, status: true },
  });
  if (rows.length !== ids.length) throw new QrAttendanceError("bank_not_found");
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const r = byId.get(id)!;
    if (r.status === "archived" || !(QR_QUESTION_TYPES as readonly string[]).includes(r.type))
      throw new QrAttendanceError("validation_failed", "question_not_allowed");
    return { id: r.id, type: r.type, prompt: r.prompt, config: r.config, points: r.points, bankQuestionId: r.id };
  });
}

export async function listQrQuizQuestions(
  actorUserId: string,
  sectionId: string,
  quizId: string,
  db: PrismaClient = prisma,
): Promise<{ questions: Array<{ id: string; type: string; prompt: string }>; skipped: number }> {
  const section = await loadQrSection(sectionId, db);
  await assertQrSection(actorUserId, section, db);
  const { questions, skipped } = await loadLessonQuizQuestions(section.courseId, quizId, db);
  return { questions: questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt })), skipped };
}

// ── Chuẩn bị và mở ───────────────────────────────────────────────────────

export interface QrPreparation {
  section: { id: string; name: string; label: string; courseId: string; courseTitle: string; isDefault: boolean };
  choice:
    | { kind: "meetings"; meetings: Array<{ id: string; seq: number | null; startsAt: string; endsAt: string; adhoc: boolean }> }
    | { kind: "adhoc"; scheduled: boolean };
  runningSessionId: string | null;
  banks: Array<{ id: string; name: string; questionCount: number }>;
  quizzes: QrQuizSummary[];
}

async function findRunningSession(sectionId: string, db: DbClient, now: Date): Promise<string | null> {
  const rows = await db.qrAttendanceSession.findMany({
    where: { endedAt: null, meeting: { sectionId, status: { not: "cancelled" } } },
    orderBy: { createdAt: "desc" },
    select: { id: true, intakeClosesAt: true, endedAt: true, attempts: { where: { closedAt: null }, select: { deadlineAt: true } } },
  });
  return rows.find((s) => qrPhase(s, s.attempts.map((a) => a.deadlineAt), now) !== "ended")?.id ?? null;
}

export async function prepareQrSession(
  actorUserId: string,
  sectionId: string,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<QrPreparation> {
  const section = await loadQrSection(sectionId, db);
  const scope = await assertQrSection(actorUserId, section, db);
  const choice = await chooseMeeting(actorUserId, section, scope, db, now);
  const banks = await db.questionBank.findMany({
    where: await usableBankWhere(actorUserId, section.courseId, db),
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, _count: { select: { questions: { where: USABLE_QUESTION } } } },
  });
  return {
    section: {
      id: section.id,
      name: section.name,
      label: await qrSectionLabel(section, db),
      courseId: section.courseId,
      courseTitle: section.course.title,
      isDefault: section.isDefault,
    },
    choice:
      choice.kind === "meetings"
        ? {
            kind: "meetings",
            meetings: choice.meetings.map((m) => ({
              id: m.id,
              seq: m.seq,
              startsAt: m.startsAt.toISOString(),
              endsAt: m.endsAt.toISOString(),
              adhoc: m.adhoc,
            })),
          }
        : choice,
    runningSessionId: await findRunningSession(sectionId, db, now),
    banks: banks.map((b) => ({ id: b.id, name: b.name, questionCount: b._count.questions })),
    quizzes: await listLessonQuizzes(section.courseId, db),
  };
}

const OpenInput = z.object({
  sectionId: z.string().min(1),
  meetingId: z.string().min(1).optional(),
  adhocDurationMin: z.number().int().min(15).max(480).optional(),
  bankQuestionIds: z.array(z.string().min(1)).max(200).default([]),
  quizQuestionIds: z.array(z.string().min(1)).max(200).default([]),
  quickQuestions: z.array(z.unknown()).max(QR_MAX_QUESTIONS).default([]),
  settings: z.unknown().optional(),
});

export async function openQrSession(
  actorUserId: string,
  raw: unknown,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ sessionId: string; meetingId: string }> {
  const parsed = OpenInput.safeParse(raw);
  if (!parsed.success) throw new QrAttendanceError("validation_failed", parsed.error.flatten());
  const input = parsed.data;
  const section = await loadQrSection(input.sectionId, db);
  const scope = await assertQrSection(actorUserId, section, db);

  const questions = [
    ...(await snapshotBankQuestions(actorUserId, section.courseId, [...new Set(input.bankQuestionIds)], db)),
    ...(await snapshotQuizQuestions(section.courseId, [...new Set(input.quizQuestionIds)], db)),
    ...input.quickQuestions.map(buildQuickQuestion),
  ];
  const settings = resolveQrSettings(input.settings ?? {}, questions.length);

  // Phiên cũ đã hết việc mà chưa ai ngó tới phải được đóng trước, nếu không nó chặn phiên mới.
  const unfinished = await db.qrAttendanceSession.findMany({ where: { endedAt: null, meeting: { sectionId: section.id } }, select: { id: true } });
  for (const old of unfinished) await finalizeDueQr({ sessionId: old.id }, db, now);

  try {
    return await db.$transaction(async (tx) => {
      // Khoá hàng lớp: bấm "Mở" hai lần cùng lúc không được sinh hai buổi tự tạo.
      await tx.$queryRaw`SELECT "id" FROM "Cohort" WHERE "id" = ${section.id} FOR UPDATE`; // model CourseSection
      const meetingId = await resolveMeeting(tx, actorUserId, section, scope, input, now);
      const session = await tx.qrAttendanceSession.create({
        data: {
          meetingId,
          openedById: actorUserId,
          secret: randomBytes(32).toString("base64url"),
          settings: settings as unknown as Prisma.InputJsonValue,
          questions: questions as unknown as Prisma.InputJsonValue,
          intakeClosesAt: new Date(now.getTime() + settings.intakeMin * 60_000),
          createdAt: now,
        },
        select: { id: true },
      });
      await emitEvent(
        actorUserId,
        LearningEventType.AttendanceQrOpened,
        {
          sessionId: session.id,
          meetingId,
          sectionId: section.id,
          courseId: section.courseId,
          questionCount: questions.length,
          perStudent: settings.perStudent,
          durationSec: settings.durationSec,
          intakeMin: settings.intakeMin,
          minCorrect: settings.minCorrect,
          requireRescan: settings.requireRescan,
        },
        { courseId: section.courseId },
        tx,
      );
      return { sessionId: session.id, meetingId };
    });
  } catch (e) {
    // Chỉ mục duy nhất từng phần: mỗi buổi một phiên chưa kết thúc.
    // Chỉ xét `code`: `instanceof` lỗi Prisma không tin được qua ranh giới bundle của Next (xem learning/events.ts).
    if ((e as { code?: string }).code === "P2002") throw new QrAttendanceError("session_running");
    throw e;
  }
}

async function resolveMeeting(
  tx: DbClient,
  actorUserId: string,
  section: QrSection,
  scope: TeachingScope,
  input: z.infer<typeof OpenInput>,
  now: Date,
): Promise<string> {
  const choice = await chooseMeeting(actorUserId, section, scope, tx, now);
  if (input.meetingId) {
    const found = choice.kind === "meetings" && choice.meetings.some((m) => m.id === input.meetingId);
    if (!found) throw new QrAttendanceError("meeting_not_now");
    return input.meetingId;
  }
  if (choice.kind === "meetings") {
    if (choice.meetings.length > 1) throw new QrAttendanceError("validation_failed", "meeting_required");
    return choice.meetings[0]!.id;
  }
  const durationMin = input.adhocDurationMin ?? QR_ADHOC_DURATION_MIN;
  const meeting = await tx.classMeeting.create({
    data: { sectionId: section.id, startsAt: now, endsAt: new Date(now.getTime() + durationMin * 60_000), adhoc: true },
    select: { id: true },
  });
  await emitEvent(
    actorUserId,
    LearningEventType.ClassMeetingAdhocAdded,
    { meetingId: meeting.id, sectionId: section.id, courseId: section.courseId },
    { courseId: section.courseId },
    tx,
  );
  return meeting.id;
}

// ── Điều khiển phiên ─────────────────────────────────────────────────────

const SESSION_INCLUDE = {
  meeting: {
    select: {
      id: true,
      sectionId: true,
      startsAt: true,
      endsAt: true,
      status: true,
      plannedTeacherId: true,
      section: { select: { id: true, name: true, isDefault: true, courseId: true, instructorId: true } },
    },
  },
  attempts: { where: { closedAt: null }, select: { deadlineAt: true } },
} satisfies Prisma.QrAttendanceSessionInclude;

/** Đọc phiên kèm buổi và lớp, sau khi kiểm người này được dạy buổi đó. */
export async function loadTeacherQrSession(actorUserId: string, sessionId: string, db: DbClient) {
  const session = await db.qrAttendanceSession.findUnique({ where: { id: sessionId }, include: SESSION_INCLUDE });
  if (!session) throw new QrAttendanceError("session_not_found");
  await assertCanTeachMeeting(actorUserId, session.meeting, db);
  return session;
}

export async function extendQrIntake(
  actorUserId: string,
  sessionId: string,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ intakeClosesAt: string }> {
  const s = await loadTeacherQrSession(actorUserId, sessionId, db);
  if (s.meeting.status === "cancelled" || qrPhase(s, s.attempts.map((a) => a.deadlineAt), now) === "ended")
    throw new QrAttendanceError("session_closed");
  const next = new Date(Math.max(now.getTime(), s.intakeClosesAt.getTime()) + QR_EXTEND_SEC * 1000);
  const r = await db.qrAttendanceSession.updateMany({ where: { id: sessionId, endedAt: null }, data: { intakeClosesAt: next } });
  if (r.count === 0) throw new QrAttendanceError("session_closed");
  return { intakeClosesAt: next.toISOString() };
}

/** "Kết thúc": dừng ngay, huỷ mọi vé, chốt mọi lượt đang làm. */
export async function endQrSession(
  actorUserId: string,
  sessionId: string,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ closedAttempts: number }> {
  await loadTeacherQrSession(actorUserId, sessionId, db);
  await finalizeDueQr({ sessionId }, db, now);
  return db.$transaction(
    async (tx) => {
      if (!(await claimQrEnd(tx, sessionId, now, true))) return { closedAttempts: 0 };
      const open = await tx.qrAttendanceAttempt.findMany({
        where: { sessionId, closedAt: null },
        select: { id: true, session: { select: { settings: true } } },
      });
      let closedAttempts = 0;
      for (const a of open) if (await closeQrAttempt(tx, a.id, forcedCloseMode(a.session.settings, now), now)) closedAttempts++;
      await emitQrEnded(tx, sessionId, true, actorUserId);
      return { closedAttempts };
    },
    { timeout: 30_000 },
  );
}

export interface QrProjectorView {
  phase: QrPhase;
  sectionLabel: string;
  meetingStartsAt: string;
  intakeRemainingMs: number;
  code: { slot: number; sig: string; remainingMs: number } | null;
  counts: { roster: number; present: number; working: number; toCheck: number };
}

/** Dữ liệu màn chiếu: chỉ con số và mã hiện hành — không tên, không khoá bí mật. */
export async function getQrProjector(
  actorUserId: string,
  sessionId: string,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<QrProjectorView> {
  await loadTeacherQrSession(actorUserId, sessionId, db);
  await finalizeDueQr({ sessionId }, db, now);
  const s = await loadTeacherQrSession(actorUserId, sessionId, db);
  const phase = s.meeting.status === "cancelled" ? "ended" : qrPhase(s, s.attempts.map((a) => a.deadlineAt), now);
  const roster = await db.enrollment.findMany({
    where: { sectionId: s.meeting.sectionId, status: { in: [...COUNTED_ENROLLMENT] } },
    select: { userId: true },
  });
  const [present, working, flags] = await Promise.all([
    db.studentAttendance.count({
      where: { meetingId: s.meetingId, status: { in: [...PRESENT_STATUSES] }, userId: { in: roster.map((r) => r.userId) } },
    }),
    db.qrAttendanceAttempt.findMany({ where: { session: { meetingId: s.meetingId }, closedAt: null }, distinct: ["userId"], select: { userId: true } }),
    computeQrFlags(s.meetingId, db),
  ]);
  const slot = qrSlot(now);
  return {
    phase,
    sectionLabel: await qrSectionLabel(s.meeting.section, db),
    meetingStartsAt: s.meeting.startsAt.toISOString(),
    intakeRemainingMs: phase === "ended" ? 0 : Math.max(0, s.intakeClosesAt.getTime() - now.getTime()),
    code: phase === "ended" ? null : { slot, sig: signQrCode(s.secret, s.id, slot), remainingMs: qrSlotRemainingMs(now) },
    counts: { roster: roster.length, present, working: working.length, toCheck: flags.size },
  };
}
