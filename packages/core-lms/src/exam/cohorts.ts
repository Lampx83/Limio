/**
 * A5.2 — Cohort + ExamSchedule services (P1.5 T4-D2).
 *
 * Cohort = administrative grouping (lớp K65A-DSAI-2025-2). Separate from
 * Enrollment so a learner can be in multiple cohorts of the same course
 * (decision #2 in PLAN-A5).
 *
 * ExamSchedule = per-cohort open/close window + optional duration override.
 * Used to gate startExamAttempt instead of the simpler Exam.openAt/closeAt.
 */

import { z } from "zod";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { assertCanEditExam } from "../courses/authz";
import { assertCanEditCourseOrOrgAdmin } from "../courses/teachingScope";
import { ensureTeachRoleForAssignment } from "../courses/instructors";
import { isUserEnrolled } from "../learning/enroll";
import { ensureDefaultRoomForSession } from "./exam-rooms";
import type { RevealPolicy } from "./reveal-policy";
import { capDurationToWindow, isSessionOpen, sessionOpenState } from "./session-window";
import { ExamError } from "./types";
import { LearningEventType } from "@feedbackme/shared-types";
import { courseIdOf, emitOrganizeEvent } from "./organize-events";
import { clampSessionCap, getPlanLimit } from "../plans/quota";

// ============================================================================
// Cohort CRUD
// ============================================================================

export const CreateCohortInput = z.object({
  name: z.string().min(1).max(200).trim(),
  // PR2.12 — Mã lớp do trường định nghĩa (6-8 ký tự, uppercase). SV gõ mã này
  // ở form open-mode. Unique trong course.
  code: z.string().min(4).max(16).trim().optional(),
  // PR2.12 — GV phụ trách lớp (1 GV : N cohort).
  instructorId: z.string().uuid().optional(),
  description: z.string().max(2000).optional(),
});

export async function createCohort(
  actorUserId: string,
  courseId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ id: string }> {
  await assertCanEditCourseOrOrgAdmin(actorUserId, courseId, db);
  const parsed = CreateCohortInput.safeParse(rawInput);
  if (!parsed.success)
    throw new ExamError("validation_failed", parsed.error.flatten());
  try {
    const c = await db.courseSection.create({
      data: {
        courseId,
        name: parsed.data.name,
        code: parsed.data.code ? parsed.data.code.toUpperCase() : null,
        instructorId: parsed.data.instructorId ?? null,
        description: parsed.data.description ?? null,
      },
      select: { id: true },
    });
    // Phân giảng đi kèm quyền dạy (xem ensureTeachRoleForAssignment).
    if (parsed.data.instructorId) await ensureTeachRoleForAssignment(actorUserId, courseId, parsed.data.instructorId, db);
    return c;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      throw new ExamError("cohort_name_taken");
    }
    throw e;
  }
}

export interface CohortExamClassItem {
  id: string;
  code: string;
  roomLocation: string | null;
  expectedStudentCount: number | null;
  actualCandidateCount: number;
  // PR2.18 — Per-session room instances ứng với examClass code này.
  rooms: Array<{
    roomId: string;
    sessionId: string;
    sessionCode: string | null;
    sessionTitle: string | null;
    locationNote: string | null;
    proctorUserId: string;
    proctorName: string;
    sourceRowNum: number | null;
  }>;
}

export interface CohortListItem {
  id: string;
  name: string;
  code: string | null;
  instructorId: string | null;
  instructorName: string | null;
  description: string | null;
  examClasses: CohortExamClassItem[];
  memberCount: number;
  scheduleCount: number;
  createdAt: string;
}

export async function listCohorts(
  actorUserId: string,
  courseId: string,
  options: { roundId?: string } = {},
  db: PrismaClient = prisma,
): Promise<CohortListItem[]> {
  await assertCanEditCourseOrOrgAdmin(actorUserId, courseId, db);
  const rows = await db.courseSection.findMany({
    where: { courseId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      instructorId: true,
      description: true,
      createdAt: true,
      instructor: { select: { displayName: true } },
      examClasses: {
        select: {
          id: true,
          code: true,
          roomLocation: true,
          expectedStudentCount: true,
        },
        orderBy: { code: "asc" },
      },
      _count: { select: { members: true, schedules: true } },
    },
  });
  // PR2.16+PR2.18 — Resolve ExamRoom instances per examClass code. Aggregate
  // candidate counts AND collect per-session room info (id, session, proctor).
  // Scoped to course; if roundId provided, restrict rooms to that round.
  const allCodes = Array.from(
    new Set(rows.flatMap((r) => r.examClasses.map((ec) => ec.code))),
  );
  const candidateCounts = new Map<string, number>();
  const roomsByCode = new Map<string, CohortExamClassItem["rooms"]>();
  if (allCodes.length > 0) {
    const rooms = await db.examRoom.findMany({
      where: {
        name: { in: allCodes },
        exam: { courseId },
        ...(options.roundId ? { session: { roundId: options.roundId } } : {}),
      },
      select: {
        id: true,
        name: true,
        locationNote: true,
        sourceRowNum: true,
        proctorUserId: true,
        proctor: { select: { displayName: true } },
        sessionId: true,
        session: { select: { code: true, title: true } },
        _count: { select: { candidates: true } },
      },
    });
    for (const room of rooms) {
      candidateCounts.set(
        room.name,
        (candidateCounts.get(room.name) ?? 0) + room._count.candidates,
      );
      const existing = roomsByCode.get(room.name) ?? [];
      existing.push({
        roomId: room.id,
        sessionId: room.sessionId,
        sessionCode: room.session.code,
        sessionTitle: room.session.title,
        locationNote: room.locationNote,
        proctorUserId: room.proctorUserId,
        proctorName: room.proctor.displayName,
        sourceRowNum: room.sourceRowNum,
      });
      roomsByCode.set(room.name, existing);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    instructorId: r.instructorId,
    instructorName: r.instructor?.displayName ?? null,
    description: r.description,
    examClasses: r.examClasses.map((ec) => ({
      ...ec,
      actualCandidateCount: candidateCounts.get(ec.code) ?? 0,
      rooms: roomsByCode.get(ec.code) ?? [],
    })),
    memberCount: r._count.members,
    scheduleCount: r._count.schedules,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ============================================================================
// CohortExamClass CRUD (PR2.15)
// ============================================================================

export const AddExamClassInput = z.object({
  code: z.string().min(1).max(32).trim(),
  roomLocation: z.string().max(200).optional().nullable(),
});

export async function addCohortExamClass(
  actorUserId: string,
  cohortId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ id: string; code: string; roomLocation: string | null }> {
  const cohort = await assertCanEditCohort(actorUserId, cohortId, db);
  const parsed = AddExamClassInput.safeParse(rawInput);
  if (!parsed.success)
    throw new ExamError("validation_failed", parsed.error.flatten());
  try {
    const row = await db.cohortExamClass.create({
      data: {
        cohortId,
        courseId: cohort.courseId,
        code: parsed.data.code.toUpperCase(),
        roomLocation: parsed.data.roomLocation?.trim() || null,
      },
      select: { id: true, code: true, roomLocation: true },
    });
    return row;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      throw new ExamError("validation_failed", { reason: "code_taken" });
    throw e;
  }
}

export async function deleteCohortExamClass(
  actorUserId: string,
  examClassId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const row = await db.cohortExamClass.findUnique({
    where: { id: examClassId },
    select: { cohortId: true },
  });
  if (!row)
    throw new ExamError("validation_failed", { reason: "exam_class_not_found" });
  await assertCanEditCohort(actorUserId, row.cohortId, db);
  await db.cohortExamClass.delete({ where: { id: examClassId } });
}

export async function assertCanEditCohort(
  actorUserId: string,
  cohortId: string,
  db: PrismaClient = prisma,
): Promise<{ id: string; courseId: string }> {
  const c = await db.courseSection.findUnique({
    where: { id: cohortId },
    select: { id: true, courseId: true },
  });
  if (!c) throw new ExamError("cohort_not_found");
  await assertCanEditCourseOrOrgAdmin(actorUserId, c.courseId, db);
  return c;
}

export async function updateCohort(
  actorUserId: string,
  cohortId: string,
  patch: {
    name?: string;
    code?: string | null;
    instructorId?: string | null;
    description?: string | null;
  },
  db: PrismaClient = prisma,
): Promise<void> {
  const cohort = await assertCanEditCohort(actorUserId, cohortId, db);
  const data: {
    name?: string;
    code?: string | null;
    instructorId?: string | null;
    description?: string | null;
  } = {};
  if (patch.name !== undefined) {
    const n = patch.name.trim();
    if (!n) throw new ExamError("validation_failed");
    data.name = n;
  }
  if (patch.code !== undefined) {
    data.code = patch.code === null ? null : patch.code.trim().toUpperCase();
  }
  if (patch.instructorId !== undefined) data.instructorId = patch.instructorId;
  if (patch.description !== undefined) data.description = patch.description;
  if (Object.keys(data).length === 0) return;
  try {
    await db.courseSection.update({ where: { id: cohortId }, data });
    // Phân giảng đi kèm quyền dạy (xem ensureTeachRoleForAssignment).
    if (data.instructorId) await ensureTeachRoleForAssignment(actorUserId, cohort.courseId, data.instructorId, db);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      throw new ExamError("cohort_name_taken");
    throw e;
  }
}

export async function deleteCohort(
  actorUserId: string,
  cohortId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  await assertCanEditCohort(actorUserId, cohortId, db);
  // Lớp gắn với ca thi (ExamSession.cohortId) và thí sinh của lớp; xoá lớp có
  // thể kéo theo bài làm. Có bài làm thì chặn.
  const attempts = await db.examAttempt.count({
    where: {
      OR: [
        { session: { cohortId } },
        { candidate: { cohortId } },
      ],
    },
  });
  if (attempts > 0) throw new ExamError("cohort_has_attempts");
  await db.courseSection.delete({ where: { id: cohortId } });
}

// ============================================================================
// Membership
// ============================================================================

/**
 * Add users (by email) to a cohort. Skips users not enrolled in the cohort's
 * course (would be useless — schedules require enrollment too).
 */
export async function addCohortMembers(
  actorUserId: string,
  cohortId: string,
  userEmailsOrIds: string[],
  db: PrismaClient = prisma,
): Promise<{ added: number; skipped: { input: string; reason: string }[] }> {
  const cohort = await assertCanEditCohort(actorUserId, cohortId, db);

  // Resolve emails → user ids. Accept either email or uuid.
  const emails = userEmailsOrIds.filter((s) => s.includes("@"));
  const ids = userEmailsOrIds.filter((s) => !s.includes("@"));
  const users = await db.user.findMany({
    where: { OR: [{ email: { in: emails } }, { id: { in: ids } }] },
    select: { id: true, email: true },
  });
  const byKey = new Map<string, string>();
  for (const u of users) {
    byKey.set(u.email, u.id);
    byKey.set(u.id, u.id);
  }

  let added = 0;
  const skipped: { input: string; reason: string }[] = [];
  for (const input of userEmailsOrIds) {
    const uid = byKey.get(input);
    if (!uid) {
      skipped.push({ input, reason: "user_not_found" });
      continue;
    }
    const enrolled = await isUserEnrolled(uid, cohort.courseId, db);
    if (!enrolled) {
      skipped.push({ input, reason: "not_enrolled" });
      continue;
    }
    try {
      await db.cohortMember.create({
        data: { cohortId, userId: uid },
      });
      added++;
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") {
        skipped.push({ input, reason: "already_member" });
      } else {
        skipped.push({ input, reason: "error" });
      }
    }
  }
  return { added, skipped };
}

export async function removeCohortMember(
  actorUserId: string,
  cohortId: string,
  userId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  await assertCanEditCohort(actorUserId, cohortId, db);
  await db.cohortMember.deleteMany({ where: { cohortId, userId } });
}

export interface CohortMemberItem {
  userId: string;
  displayName: string;
  email: string;
  joinedAt: string;
}

export async function listCohortMembers(
  actorUserId: string,
  cohortId: string,
  db: PrismaClient = prisma,
): Promise<CohortMemberItem[]> {
  await assertCanEditCohort(actorUserId, cohortId, db);
  const rows = await db.cohortMember.findMany({
    where: { cohortId },
    orderBy: { joinedAt: "asc" },
    select: {
      userId: true,
      joinedAt: true,
      user: { select: { displayName: true, email: true } },
    },
  });
  return rows.map((r) => ({
    userId: r.userId,
    displayName: r.user.displayName,
    email: r.user.email,
    joinedAt: r.joinedAt.toISOString(),
  }));
}

// ============================================================================
// ExamSession (legacy: ExamSchedule) CRUD
//
// A5.3 PR1c.5 — Service functions renamed in PR1c.2; deprecated aliases dropped
// here. `createExamSession` now auto-ensures an `ExamRound` for the exam since
// `ExamSession.roundId` is NOT NULL.
// ============================================================================

export const CreateSessionInput = z
  .object({
    cohortId: z.string().uuid().nullable().optional(),
    // Ca thủ công không nhập giờ: opensAt = lúc tạo, closesAt = null.
    timingMode: z.enum(["scheduled", "manual"]).default("scheduled"),
    opensAt: z.coerce.date().optional(),
    closesAt: z.coerce.date().optional(),
    durationOverrideMin: z.number().int().min(1).max(24 * 60).optional().nullable(),
    // Bỏ trống = theo gói đề. Xem reveal-policy.ts.
    revealAnswers: z
      .enum(["immediately", "never", "after_close", "score_only"])
      .optional()
      .nullable(),
    ipAllowlist: z.array(z.string().min(3).max(43)).max(50).optional(),
  })
  // Hẹn giờ thì bắt buộc đủ hai mốc và phải theo đúng thứ tự.
  .refine((d) => d.timingMode === "manual" || (d.opensAt && d.closesAt), {
    message: "scheduled session requires opensAt and closesAt",
  })
  .refine(
    (d) =>
      d.timingMode === "manual" ||
      !d.opensAt ||
      !d.closesAt ||
      d.opensAt < d.closesAt,
    { message: "opensAt must be before closesAt" },
  );

async function createExamSessionImpl(
  actorUserId: string,
  examId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ id: string }> {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: { id: true, courseId: true, createdById: true },
  });
  if (!exam) throw new ExamError("exam_not_found");
  await assertCanEditExam(actorUserId, exam, db);

  const parsed = CreateSessionInput.safeParse(rawInput);
  if (!parsed.success)
    throw new ExamError("schedule_invalid_window", parsed.error.flatten());
  const d = parsed.data;

  // If cohortId set, validate it belongs to the same course.
  if (d.cohortId) {
    const cohort = await db.courseSection.findUnique({
      where: { id: d.cohortId },
      select: { courseId: true },
    });
    if (!cohort || cohort.courseId !== exam.courseId)
      throw new ExamError("cohort_not_found");
  }

  // Đường cũ theo đề (cohort): buổi đơn, không có đợt. cohortId giữ tạm cho
  // tương thích UI cũ; sẽ bỏ khi SchedulesPanel được thay.
  // Ca thủ công mở NGAY khi tạo — đó là toàn bộ lý do nó tồn tại. status=open
  // là nguồn sự thật; opensAt chỉ để hiển thị và sắp xếp danh sách.
  const isManual = d.timingMode === "manual";
  const s = await db.examSession.create({
    data: {
      examId,
      // Buổi đơn → simple. Scale mặc định của cột là formal (ca trong đợt), nên
      // phải ghi tường minh, nếu không ca này lọt vào tab Kỳ thi chính thức.
      scale: "simple",
      createdById: actorUserId,
      maxCandidates: clampSessionCap(
        undefined,
        await getPlanLimit(actorUserId, "exam.session.max_candidates", db),
      ),
      cohortId: d.cohortId ?? null,
      timingMode: d.timingMode,
      status: isManual ? "open" : "draft",
      opensAt: isManual ? new Date() : d.opensAt!,
      closesAt: isManual ? null : d.closesAt!,
      durationOverrideMin: d.durationOverrideMin ?? null,
      revealAnswers: d.revealAnswers ?? null,
      ipAllowlist: d.ipAllowlist ?? [],
    },
    select: { id: true },
  });
  // Always seed a default room so open_code candidates without a room code
  // get assigned somewhere — otherwise they end up with roomId=NULL and
  // fall out of the session results query.
  await ensureDefaultRoomForSession(actorUserId, s.id, db);
  return s;
}

export interface ExamSessionItem {
  id: string;
  cohortId: string | null;
  cohortName: string | null;
  timingMode: "scheduled" | "manual";
  status: "draft" | "open" | "closed" | "archived";
  opensAt: string;
  /** Null với ca thủ công — nó không có giờ đóng. */
  closesAt: string | null;
  /** Ca này có đang cho học sinh vào ngay lúc gọi hàm không. */
  isOpenNow: boolean;
  closedAt: string | null;
  durationOverrideMin: number | null;
  ipAllowlistCount: number;
}

export async function listExamSessions(
  actorUserId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<ExamSessionItem[]> {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: { courseId: true, createdById: true },
  });
  if (!exam) throw new ExamError("exam_not_found");
  await assertCanEditExam(actorUserId, exam, db);
  const rows = await db.examSession.findMany({
    where: { examId },
    orderBy: { opensAt: "asc" },
    select: {
      id: true,
      cohortId: true,
      opensAt: true,
      closesAt: true,
      timingMode: true,
      status: true,
      closedAt: true,
      durationOverrideMin: true,
      ipAllowlist: true,
      cohort: { select: { name: true } },
    },
  });
  const now = new Date();
  return rows.map((r) => ({
    id: r.id,
    cohortId: r.cohortId,
    cohortName: r.cohort?.name ?? null,
    timingMode: r.timingMode,
    status: r.status,
    opensAt: r.opensAt.toISOString(),
    closesAt: r.closesAt?.toISOString() ?? null,
    isOpenNow: isSessionOpen(r, now),
    closedAt: r.closedAt?.toISOString() ?? null,
    durationOverrideMin: r.durationOverrideMin,
    ipAllowlistCount: r.ipAllowlist.length,
  }));
}

/**
 * Đóng / mở lại một ca thi THỦ CÔNG.
 *
 * Chỉ áp dụng cho timingMode = manual: ca hẹn giờ đóng mở theo cửa sổ, đổi
 * status của nó không có tác dụng gì nên chặn luôn thay vì để GV tưởng đã đóng
 * mà học sinh vẫn vào được.
 *
 * Đóng ca KHÔNG đụng tới bài đang làm dở — ai đã vào thì vẫn làm hết giờ của
 * họ; đóng chỉ chặn người vào mới.
 */
async function setManualSessionOpenImpl(
  actorUserId: string,
  sessionId: string,
  open: boolean,
  db: PrismaClient = prisma,
): Promise<{ id: string; status: string }> {
  const s = await db.examSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      timingMode: true,
      exam: { select: { courseId: true, createdById: true } },
    },
  });
  if (!s) throw new ExamError("schedule_not_found");
  await assertCanEditExam(actorUserId, s.exam, db);
  if (s.timingMode !== "manual") {
    throw new ExamError("validation_failed", {
      reason: "session_not_manual",
      message: "Ca hẹn giờ đóng/mở theo lịch, không bấm tay được.",
    });
  }
  const updated = await db.examSession.update({
    where: { id: sessionId },
    data: open
      ? { status: "open", closedAt: null, closedById: null }
      : { status: "closed", closedAt: new Date(), closedById: actorUserId },
    select: { id: true, status: true },
  });
  return updated;
}

/**
 * Đổi chính sách lộ đáp án của một ca ĐÃ TẠO.
 *
 * Cần có, không phải tiện thêm: chọn lúc tạo là chọn trước khi biết buổi thi
 * diễn ra thế nào. Giáo viên chọn "không hiện" rồi cuối buổi muốn chữa đề cho
 * cả lớp thì phải sửa được, nếu không họ sẽ đi sửa cờ trên GÓI ĐỀ — mà cờ đó
 * dùng chung cho mọi ca, sửa là đụng luôn các buổi khác. Đúng cái vòng luẩn
 * quẩn mà cột trên ca sinh ra để cắt.
 *
 * `null` = trả về kế thừa gói đề.
 */
async function setSessionRevealPolicyImpl(
  actorUserId: string,
  sessionId: string,
  policy: RevealPolicy | null,
  db: PrismaClient = prisma,
): Promise<{ id: string; revealAnswers: string | null }> {
  const s = await db.examSession.findUnique({
    where: { id: sessionId },
    select: { id: true, exam: { select: { courseId: true, createdById: true } } },
  });
  if (!s) throw new ExamError("schedule_not_found");
  await assertCanEditExam(actorUserId, s.exam, db);

  return db.examSession.update({
    where: { id: sessionId },
    data: { revealAnswers: policy },
    select: { id: true, revealAnswers: true },
  });
}

async function deleteExamSessionImpl(
  actorUserId: string,
  sessionId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const s = await db.examSession.findUnique({
    where: { id: sessionId },
    select: { exam: { select: { courseId: true, createdById: true } } },
  });
  if (!s) throw new ExamError("schedule_not_found");
  await assertCanEditExam(actorUserId, s.exam, db);
  // ExamCandidate → ExamAttempt → LearningEvent đều cascade theo ca. Có bài làm
  // (gắn trực tiếp qua sessionId, hoặc qua thí sinh của ca) thì không được xoá.
  const attempts = await db.examAttempt.count({
    where: {
      OR: [{ sessionId }, { candidate: { sessionId } }],
    },
  });
  // Kèm số bài làm để popup ở giao diện nói được "đã có N bài làm".
  if (attempts > 0) throw new ExamError("session_has_attempts", { count: attempts });
  await db.examSession.delete({ where: { id: sessionId } });
}

// ============================================================================
// Eligibility gate (called from startExamAttempt)
// ============================================================================

export interface ExamEligibility {
  /** Effective duration to freeze on the attempt (in seconds). */
  durationSec: number;
  /** Schedule row that matched (or null if no schedule → exam-window fallback). */
  scheduleId: string | null;
}

/**
 * Decide whether a User can start/resume this exam right now, and what
 * duration applies. Rules:
 *
 *   1. Exam must be `published` (caller already checks but we re-check defensively).
 *   2. If exam has schedules:
 *      - At least one must be "active now" (opensAt <= now < closesAt).
 *      - Among active schedules: cohort-specific (cohortId NOT NULL) where
 *        the user is a member take priority. If none, fall back to
 *        course-wide (cohortId IS NULL) schedules.
 *      - User must still be enrolled in the course.
 *      - Effective duration = schedule.durationOverrideMin (if set) else exam.durationMin.
 *   3. If exam has NO schedules: NOT takeable. Khung giờ của đề không còn được
 *      dùng để chặn — ca thi là tầng duy nhất quyết định.
 *
 * Throws ExamError with the appropriate code; otherwise returns eligibility.
 */
export async function assertEligibleForExam(
  userId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<ExamEligibility> {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      courseId: true,
      status: true,
      openAt: true,
      closeAt: true,
      durationMin: true,
      mockMode: true,
      schedules: {
        select: {
          id: true,
          cohortId: true,
          opensAt: true,
          closesAt: true,
          timingMode: true,
          status: true,
          durationOverrideMin: true,
        },
      },
    },
  });
  if (!exam) throw new ExamError("exam_not_found");
  if (exam.status !== "published") throw new ExamError("exam_not_open");

  const now = new Date();

  // Đề không gắn khoá học không có enrollment để tra — luồng "học viên đã ghi
  // danh tự vào" không áp dụng, phải luôn vào bằng mã/link mời (joinOralSessionByCode
  // / claimByOpenCode / claimByAssignedCode), không đi qua đây.
  if (!exam.courseId) {
    throw new ExamError("exam_not_open", {
      reason: "no_course",
      message: "Đề không gắn khoá học — dùng mã/link mời để vào thi.",
    });
  }

  // Enrollment is always required for User-mode access.
  const enrolled = await isUserEnrolled(userId, exam.courseId, db);
  if (!enrolled) throw new ExamError("not_enrolled");

  // Đề luyện thi không phải lần thi có tổ chức: học viên ghi danh khoá là làm
  // được, bất cứ lúc nào, không cần ca. Ca (nếu còn sót từ trước) bị bỏ qua để
  // luyện thi không âm thầm đóng theo khung giờ cũ. Thời lượng thật là tổng giờ
  // các phần — startExamAttempt cắt theo mockExamTotalSec.
  if (exam.mockMode) {
    return { durationSec: exam.durationMin * 60, scheduleId: null };
  }

  // Đề KHÔNG có ca thi thì không thi được — dứt khoát thay vì âm thầm rơi về
  // khung giờ của đề. Khung đó là tầng thời gian thứ ba mà giao diện vẫn hiện
  // như thể có tác dụng, trong khi nó chỉ sống khi đề chưa có ca nào; kết quả
  // là giáo viên sửa nó rồi tưởng đã đổi được gì đó.
  //
  // Publish không tự mở thi nữa, nên đây là trạng thái bình thường của đề đã
  // sẵn sàng mà giáo viên chưa tổ chức.
  if (exam.schedules.length === 0) {
    throw new ExamError("exam_not_open", {
      reason: "no_session",
      message: "Đề chưa có ca thi nào — vào Tổ chức thi để mở cho học sinh.",
    });
  }

  // Schedule-driven path. Filter to "active right now" — ca hẹn giờ so cửa sổ,
  // ca thủ công so status. Xem session-window.ts.
  const active = exam.schedules.filter((s) => isSessionOpen(s, now));
  if (active.length === 0) {
    // Differentiate "not yet" vs "closed".
    const future = exam.schedules.some(
      (s) => sessionOpenState(s, now) === "not_yet",
    );
    throw new ExamError(future ? "exam_not_open" : "exam_window_closed");
  }

  // Cohort membership lookup once.
  const memberships = await db.cohortMember.findMany({
    where: { userId, cohortId: { in: active.map((s) => s.cohortId).filter((id): id is string => id !== null) } },
    select: { cohortId: true },
  });
  const userCohortIds = new Set(memberships.map((m) => m.cohortId));

  // Prefer cohort-specific schedule matches; else allow course-wide (null).
  const cohortMatch = active.find((s) => s.cohortId && userCohortIds.has(s.cohortId));
  const wide = active.find((s) => s.cohortId === null);
  const picked = cohortMatch ?? wide;

  if (!picked) {
    // All active schedules are cohort-specific and user is in none.
    throw new ExamError("cohort_required");
  }

  const durationMin = picked.durationOverrideMin ?? exam.durationMin;
  return {
    // Không vượt quá giờ đóng ca (+ ân hạn) — xem capDurationToWindow.
    durationSec: capDurationToWindow(durationMin * 60, picked.closesAt, now),
    scheduleId: picked.id,
  };
}

// ============================================================================
// Audit — mỗi hàm dưới đây bọc hàm gốc (`...Impl`) và phát LearningEvent SAU khi hàm
// gốc thành công (xem organize-events.ts). Bọc thay vì chèn vào thân hàm vì các hàm
// gốc có nhiều điểm trả về; hàm nào ném lỗi thì không phát gì.
// ============================================================================

export async function createExamSession(
  ...args: Parameters<typeof createExamSessionImpl>
): ReturnType<typeof createExamSessionImpl> {
  const [actorUserId, examId] = args;
  const db = args[3] ?? prisma;
  const s = await createExamSessionImpl(...args);
  await emitOrganizeEvent(
    actorUserId,
    LearningEventType.ExamSessionCreated,
    { sessionId: s.id, examId },
    await courseIdOf({ examId }, db),
    db,
  );
  return s;
}

export async function deleteExamSession(
  ...args: Parameters<typeof deleteExamSessionImpl>
): ReturnType<typeof deleteExamSessionImpl> {
  const [actorUserId, sessionId] = args;
  const db = args[2] ?? prisma;
  const courseId = await courseIdOf({ sessionId }, db);
  await deleteExamSessionImpl(...args);
  await emitOrganizeEvent(actorUserId, LearningEventType.ExamSessionDeleted, { sessionId }, courseId, db);
}

export async function setManualSessionOpen(
  ...args: Parameters<typeof setManualSessionOpenImpl>
): ReturnType<typeof setManualSessionOpenImpl> {
  const [actorUserId, sessionId, open] = args;
  const db = args[3] ?? prisma;
  const r = await setManualSessionOpenImpl(...args);
  await emitOrganizeEvent(
    actorUserId,
    open ? LearningEventType.ExamSessionOpened : LearningEventType.ExamSessionClosed,
    { sessionId },
    await courseIdOf({ sessionId }, db),
    db,
  );
  return r;
}

export async function setSessionRevealPolicy(
  ...args: Parameters<typeof setSessionRevealPolicyImpl>
): ReturnType<typeof setSessionRevealPolicyImpl> {
  const [actorUserId, sessionId, policy] = args;
  const db = args[3] ?? prisma;
  const r = await setSessionRevealPolicyImpl(...args);
  await emitOrganizeEvent(
    actorUserId,
    LearningEventType.ExamSessionRevealPolicyChanged,
    { sessionId, policy },
    await courseIdOf({ sessionId }, db),
    db,
  );
  return r;
}
