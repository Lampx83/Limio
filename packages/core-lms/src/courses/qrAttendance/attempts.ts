/**
 * Phía sinh viên của điểm danh QR (CENTER.C2-QR): quét, bắt đầu, lưu, quét lại, nộp. Sinh viên chỉ chạm được lượt
 * của chính mình, và chỉ trên đúng trình duyệt đã bắt đầu lượt.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import type { DbClient } from "../../auth/tokens";
import { emitEvent } from "../../learning/events";
import { closeQrAttempt, finalizeDueQr, type QrAttemptResult } from "./close";
import { readQrTicket, signQrTicket, verifyQrCode } from "./code";
import { QR_RESCAN_PROOF_MS, QR_SUBMIT_GRACE_MS } from "./constants";
import { QrAttendanceError } from "./errors";
import { qrPhase, type QrPhase } from "./phase";
import { drawQuestionIds, toStudentQuestion, type QrQuestion, type QrSettings, type QrStudentQuestion } from "./questions";
import { qrSectionLabel } from "./sectionLabel";

const COUNTED_ENROLLMENT = ["active", "completed"] as const;
const MAX_ANSWER_CHARS = 5_000;

export interface QrDevice {
  deviceHash: string;
  ticket?: string;
}

export type QrStudentState =
  | { state: "not_in_section"; sectionName: string }
  | { state: "already_present" }
  | { state: "closed" }
  | { state: "need_scan" }
  | { state: "ready"; sectionName: string; questionCount: number; durationSec: number; requireRescan: boolean }
  | {
      state: "working";
      remainingMs: number;
      requireRescan: boolean;
      rescanProofMs: number;
      questions: QrStudentQuestion[];
      answers: Record<string, unknown>;
    }
  | { state: "done"; result: "present" | "late" | "conflict" | "failed" | "not_submitted"; correctCount: number; total: number };

async function loadSession(sessionId: string, db: DbClient) {
  const s = await db.qrAttendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      meeting: {
        select: { id: true, status: true, sectionId: true, section: { select: { name: true, isDefault: true, courseId: true } } },
      },
      attempts: { where: { closedAt: null }, select: { deadlineAt: true } },
    },
  });
  if (!s) throw new QrAttendanceError("session_not_found");
  return s;
}

type LoadedSession = Awaited<ReturnType<typeof loadSession>>;

const phaseOf = (s: LoadedSession, now: Date): QrPhase =>
  s.meeting.status === "cancelled" ? "ended" : qrPhase(s, s.attempts.map((a) => a.deadlineAt), now);

const settingsOf = (s: { settings: unknown }) => s.settings as QrSettings;

function assertNotCancelled(s: LoadedSession) {
  if (s.meeting.status === "cancelled") throw new QrAttendanceError("session_closed");
}

const findAttempt = (userId: string, sessionId: string, db: DbClient) =>
  db.qrAttendanceAttempt.findUnique({ where: { sessionId_userId: { sessionId, userId } } });

async function ownAttempt(userId: string, sessionId: string, deviceHash: string, db: DbClient) {
  const a = await findAttempt(userId, sessionId, db);
  if (!a) throw new QrAttendanceError("attempt_not_found");
  if (a.deviceHash !== deviceHash) throw new QrAttendanceError("attempt_other_device");
  return a;
}

function assertWorking(a: { closedAt: Date | null; deadlineAt: Date }, now: Date) {
  if (a.closedAt || now.getTime() > a.deadlineAt.getTime() + QR_SUBMIT_GRACE_MS) throw new QrAttendanceError("attempt_closed");
}

async function isMember(userId: string, sectionId: string, db: DbClient): Promise<boolean> {
  const e = await db.enrollment.findFirst({ where: { userId, sectionId, status: { in: [...COUNTED_ENROLLMENT] } }, select: { id: true } });
  return e !== null;
}

const attendanceRow = (meetingId: string, userId: string, db: DbClient) =>
  db.studentAttendance.findUnique({ where: { meetingId_userId: { meetingId, userId } }, select: { status: true } });

const isPresent = (status: string | undefined) => status === "present" || status === "late";

// ── Quét mã ──────────────────────────────────────────────────────────────

/** Quét mã đang chiếu: người mới nhận vé; người đang làm dở trên máy này được tính là quét lại. */
export async function enterQr(
  input: { sessionId: string; slot: number; sig: string; deviceHash: string; userId: string | null },
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ kind: "ticket"; ticket: string } | { kind: "rescanned" }> {
  const s = await loadSession(input.sessionId, db);
  assertNotCancelled(s);
  if (input.userId) {
    const a = await findAttempt(input.userId, s.id, db);
    if (a && !a.closedAt && a.deviceHash === input.deviceHash) {
      // Phiên không bắt quét lại thì quét lần nữa chỉ là mở lại bài đang làm.
      if (settingsOf(s).requireRescan) await rescanQr(input.userId, s.id, input.deviceHash, input, db, now);
      return { kind: "rescanned" };
    }
  }
  const phase = phaseOf(s, now);
  if (phase === "ended") throw new QrAttendanceError("session_closed");
  if (phase === "submit_only") throw new QrAttendanceError("intake_closed");
  if (!verifyQrCode(s.secret, s.id, input, now)) throw new QrAttendanceError("code_expired");
  return { kind: "ticket", ticket: signQrTicket(s.secret, s.id, input.deviceHash, input.slot, now) };
}

export async function getQrStudentState(
  userId: string,
  sessionId: string,
  device: QrDevice,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<QrStudentState> {
  await finalizeDueQr({ sessionId }, db, now);
  const s = await loadSession(sessionId, db);
  const settings = settingsOf(s);
  const a = await findAttempt(userId, sessionId, db);
  if (a) {
    const ids = a.questionIds as string[];
    if (!a.closedAt) {
      if (s.meeting.status === "cancelled") return { state: "closed" };
      if (a.deviceHash !== device.deviceHash) throw new QrAttendanceError("attempt_other_device");
      const byId = new Map((s.questions as unknown as QrQuestion[]).map((q) => [q.id, q]));
      return {
        state: "working",
        remainingMs: Math.max(0, a.deadlineAt.getTime() - now.getTime()),
        requireRescan: settings.requireRescan,
        rescanProofMs: a.rescanAt ? Math.max(0, QR_RESCAN_PROOF_MS - (now.getTime() - a.rescanAt.getTime())) : 0,
        questions: ids.map((id) => toStudentQuestion(byId.get(id)!, a.id)),
        answers: a.answers as Record<string, unknown>,
      };
    }
    let result: "present" | "late" | "conflict" | "failed" | "not_submitted";
    if (a.passed) {
      const status = (await attendanceRow(s.meetingId, userId, db))?.status;
      result = status === "present" || status === "late" ? status : "conflict";
    } else {
      result = a.submittedAt ? "failed" : "not_submitted";
    }
    return { state: "done", result, correctCount: a.correctCount ?? 0, total: ids.length };
  }
  if (!(await isMember(userId, s.meeting.sectionId, db)))
    return { state: "not_in_section", sectionName: await qrSectionLabel(s.meeting.section, db) };
  if (isPresent((await attendanceRow(s.meetingId, userId, db))?.status)) return { state: "already_present" };
  const phase = phaseOf(s, now);
  if (phase === "ended") return { state: "closed" };
  if (readQrTicket(s.secret, s.id, device.deviceHash, device.ticket, now)) {
    return {
      state: "ready",
      sectionName: await qrSectionLabel(s.meeting.section, db),
      questionCount: settings.perStudent,
      durationSec: settings.durationSec,
      requireRescan: settings.requireRescan,
    };
  }
  return phase === "open" ? { state: "need_scan" } : { state: "closed" };
}

// ── Làm bài ──────────────────────────────────────────────────────────────

/** Mỗi trình duyệt chỉ thuộc một người trong cả buổi. Lần thử của người khác được ghi lại rồi mới từ chối. */
async function claimDevice(s: LoadedSession, userId: string, deviceHash: string, db: PrismaClient) {
  const meetingId = s.meetingId;
  await db.qrAttendanceDevice.createMany({ data: [{ meetingId, deviceHash, userId }], skipDuplicates: true });
  const holder = await db.qrAttendanceDevice.findUniqueOrThrow({
    where: { meetingId_deviceHash: { meetingId, deviceHash } },
    select: { userId: true },
  });
  if (holder.userId === userId) return;
  const courseId = s.meeting.section.courseId;
  await db.$transaction(async (tx) => {
    await tx.qrAttendanceDeviceBlock.create({ data: { sessionId: s.id, userId, ownerUserId: holder.userId, deviceHash } });
    await emitEvent(
      userId,
      LearningEventType.AttendanceQrDeviceBlocked,
      { sessionId: s.id, meetingId, sectionId: s.meeting.sectionId, courseId },
      { courseId },
      tx,
    );
  });
  throw new QrAttendanceError("device_taken");
}

export async function startQrAttempt(
  userId: string,
  sessionId: string,
  device: QrDevice,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ attemptId: string }> {
  await finalizeDueQr({ sessionId }, db, now);
  const s = await loadSession(sessionId, db);
  if (phaseOf(s, now) === "ended") throw new QrAttendanceError("session_closed");
  if (!(await isMember(userId, s.meeting.sectionId, db))) throw new QrAttendanceError("not_in_section");
  const resume = (a: { id: string; deviceHash: string }) => {
    if (a.deviceHash !== device.deviceHash) throw new QrAttendanceError("attempt_other_device");
    return { attemptId: a.id };
  };
  const existing = await findAttempt(userId, sessionId, db);
  if (existing) return resume(existing);
  if (isPresent((await attendanceRow(s.meetingId, userId, db))?.status)) throw new QrAttendanceError("already_present");
  const ticket = readQrTicket(s.secret, s.id, device.deviceHash, device.ticket, now);
  if (!ticket) throw new QrAttendanceError("ticket_expired");
  await claimDevice(s, userId, device.deviceHash, db);

  const settings = settingsOf(s);
  const id = randomUUID();
  try {
    await db.$transaction(async (tx) => {
      // Giữ phiên không bị kết thúc giữa lúc tạo lượt.
      const [live] = await tx.$queryRaw<Array<{ endedAt: Date | null }>>`SELECT "endedAt" FROM "QrAttendanceSession" WHERE "id" = ${s.id} FOR SHARE`;
      if (!live || live.endedAt) throw new QrAttendanceError("session_closed");
      await tx.qrAttendanceAttempt.create({
        data: {
          id,
          sessionId: s.id,
          userId,
          deviceHash: device.deviceHash,
          entrySlot: ticket.slot,
          questionIds: drawQuestionIds(s.questions as unknown as QrQuestion[], settings.perStudent, id),
          startedAt: now,
          deadlineAt: new Date(now.getTime() + settings.durationSec * 1000),
        },
      });
    });
  } catch (e) {
    // Hai lần bấm "Bắt đầu" cùng lúc: trả lượt đã tạo.
    // Chỉ xét `code`: `instanceof` lỗi Prisma không tin được qua ranh giới bundle của Next (xem learning/events.ts).
    if ((e as { code?: string }).code === "P2002") {
      const first = await findAttempt(userId, sessionId, db);
      if (first) return resume(first);
    }
    throw e;
  }
  return { attemptId: id };
}

const AnswerInput = z
  .object({ questionId: z.string().min(1), answer: z.unknown() })
  .refine((r) => r.answer !== undefined && JSON.stringify(r.answer).length <= MAX_ANSWER_CHARS, { message: "bad_answer" });

const SubmitInput = z.object({ answers: z.record(z.unknown()).optional() });

/** Gộp bằng một câu lệnh để hai lần lưu gần như cùng lúc không đè nhau. Trả false nếu lượt đã đóng. */
async function mergeAnswers(attemptId: string, patch: Record<string, unknown>, db: DbClient): Promise<boolean> {
  const n = await db.$executeRaw`UPDATE "QrAttendanceAttempt" SET "answers" = "answers" || ${JSON.stringify(patch)}::jsonb WHERE "id" = ${attemptId} AND "closedAt" IS NULL`;
  return n === 1;
}

export async function saveQrAnswer(
  userId: string,
  sessionId: string,
  deviceHash: string,
  raw: unknown,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<void> {
  const parsed = AnswerInput.safeParse(raw);
  if (!parsed.success) throw new QrAttendanceError("validation_failed");
  const { questionId, answer } = parsed.data;
  const s = await loadSession(sessionId, db);
  const a = await ownAttempt(userId, sessionId, deviceHash, db);
  assertNotCancelled(s);
  assertWorking(a, now);
  if (!(a.questionIds as string[]).includes(questionId)) throw new QrAttendanceError("validation_failed", "question");
  if (!(await mergeAnswers(a.id, { [questionId]: answer }, db))) throw new QrAttendanceError("attempt_closed");
}

/** Chứng minh vẫn đang nhìn thấy mã chiếu lúc nộp: phải là mã của một chu kỳ SAU chu kỳ đã dùng để vào. */
export async function rescanQr(
  userId: string,
  sessionId: string,
  deviceHash: string,
  code: { slot: number; sig: string },
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<{ proofMs: number }> {
  const s = await loadSession(sessionId, db);
  const a = await ownAttempt(userId, sessionId, deviceHash, db);
  assertNotCancelled(s);
  if (s.endedAt) throw new QrAttendanceError("session_closed");
  assertWorking(a, now);
  if (!verifyQrCode(s.secret, s.id, code, now)) throw new QrAttendanceError("code_expired");
  if (code.slot <= a.entrySlot) throw new QrAttendanceError("rescan_same_cycle");
  const r = await db.qrAttendanceAttempt.updateMany({ where: { id: a.id, closedAt: null }, data: { rescanAt: now } });
  if (r.count === 0) throw new QrAttendanceError("attempt_closed");
  return { proofMs: QR_RESCAN_PROOF_MS };
}

/** Nộp lại một lượt đã tự nộp thì nhận lại kết quả cũ (mạng chậm bấm hai lần). */
function submittedResult(a: {
  submittedAt: Date | null;
  autoSubmitted: boolean;
  passed: boolean | null;
  correctCount: number | null;
  questionIds: unknown;
}): QrAttemptResult {
  if (!a.submittedAt || a.autoSubmitted) throw new QrAttendanceError("attempt_closed");
  return { passed: a.passed ?? false, correctCount: a.correctCount ?? 0, total: (a.questionIds as string[]).length };
}

export async function submitQrAttempt(
  userId: string,
  sessionId: string,
  deviceHash: string,
  raw: unknown,
  db: PrismaClient = prisma,
  now: Date = new Date(),
): Promise<QrAttemptResult> {
  const parsed = SubmitInput.safeParse(raw ?? {});
  if (!parsed.success) throw new QrAttendanceError("validation_failed");
  const s = await loadSession(sessionId, db);
  const a = await ownAttempt(userId, sessionId, deviceHash, db);
  assertNotCancelled(s);
  if (a.closedAt) return submittedResult(a);
  assertWorking(a, now);

  const ids = a.questionIds as string[];
  const patch = Object.fromEntries(
    Object.entries(parsed.data.answers ?? {}).filter(
      ([id, answer]) => ids.includes(id) && answer !== undefined && JSON.stringify(answer).length <= MAX_ANSWER_CHARS,
    ),
  );
  // Lưu trước khi xét quét lại: bị đòi quét thì câu trả lời vẫn còn.
  if (Object.keys(patch).length > 0) await mergeAnswers(a.id, patch, db);
  if (settingsOf(s).requireRescan && (!a.rescanAt || now.getTime() - a.rescanAt.getTime() > QR_RESCAN_PROOF_MS))
    throw new QrAttendanceError("rescan_required");

  const result = await db.$transaction((tx) => closeQrAttempt(tx, a.id, { submittedAt: now, auto: false }, now));
  return result ?? submittedResult(await ownAttempt(userId, sessionId, deviceHash, db));
}
