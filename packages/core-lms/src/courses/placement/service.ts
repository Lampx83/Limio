import { z } from "zod";
import { prisma, type Prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, PLACEMENT_LEVELS, type PlacementLevel, type PlacementMinScores } from "@feedbackme/shared-types";
import { emitEvent } from "../../learning/events";
import { isUserEnrolled } from "../../learning/enroll";
import { loadScoringPlan } from "../../exam/weighted-score";
import { assertCanEditCourse } from "../authz";
import { viewableSections } from "../attendanceOverview";
import { placementRetakeAllowed } from "./gate";
import { placementLevelFor, placementScoreProblem } from "./levels";

/** Kiểm tra đầu vào của khoá luyện nghe. Thiết kế: docs/superpowers/specs/2026-12-30-placement-test-design.md. */

export type PlacementErrorCode = "not_found" | "validation_failed" | "exam_not_usable" | "first_not_zero" | "not_increasing" | "above_total" | "nothing_to_retake";
export class PlacementError extends Error {
  constructor(public readonly code: PlacementErrorCode) {
    super(code);
  }
}

const Level = z.enum(PLACEMENT_LEVELS);
const Score = z.number().finite().min(0).max(100_000);
const Input = z.object({
  examId: z.string().uuid(),
  minScores: z.object({ "A1-A2": Score, "A2-B1": Score.optional(), "B1-B2": Score.optional(), "B2-C1": Score.optional() }).strict(),
  moduleLevels: z.record(z.string().uuid(), Level),
});

type ModuleLevels = Record<string, PlacementLevel>;
interface Config {
  id: string;
  examId: string;
  minScores: PlacementMinScores;
  moduleLevels: ModuleLevels;
}
const toConfig = (p: { id: string; examId: string; minScores: Prisma.JsonValue; moduleLevels: Prisma.JsonValue }): Config => ({
  id: p.id,
  examId: p.examId,
  minScores: p.minScores as PlacementMinScores,
  moduleLevels: p.moduleLevels as ModuleLevels,
});

const usableExam = (courseId: string) => ({ courseId, ownerContentItemId: null, kind: "written", mockMode: true, status: "published", purpose: { not: "survey" } }) satisfies Prisma.ExamWhereInput;

async function examSize(examId: string, db: PrismaClient): Promise<{ questions: number; minutes: number; totalPoints: number }> {
  const [plan, sections] = await Promise.all([
    loadScoringPlan(examId, db),
    db.examSection.findMany({ where: { examId }, select: { durationMin: true, _count: { select: { items: true } } } }),
  ]);
  return { totalPoints: plan.totalPoints, questions: sections.reduce((n, s) => n + s._count.items, 0), minutes: sections.reduce((n, s) => n + (s.durationMin ?? 0), 0) };
}

export interface PlacementSettings {
  courseTitle: string;
  current: { examId: string; minScores: PlacementMinScores; moduleLevels: ModuleLevels } | null;
  /** Đề dùng được: đề thi thử đã xuất bản của khoá. */
  exams: Array<{ id: string; title: string; questions: number; minutes: number; totalPoints: number }>;
  modules: Array<{ id: string; title: string; lessons: number }>;
}

export async function getPlacementSettings(actorUserId: string, courseId: string, db: PrismaClient = prisma): Promise<PlacementSettings> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const [course, placement, exams] = await Promise.all([
    db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { title: true, modules: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true, _count: { select: { lessons: true } } } } },
    }),
    db.coursePlacement.findUnique({ where: { courseId } }),
    db.exam.findMany({ where: { ...usableExam(courseId), ownerContentItemId: null }, orderBy: { createdAt: "desc" }, select: { id: true, title: true } }),
  ]);
  const current = placement && toConfig(placement);
  return {
    courseTitle: course.title,
    current: current && { examId: current.examId, minScores: current.minScores, moduleLevels: current.moduleLevels },
    exams: await Promise.all(exams.map(async (e) => ({ ...e, ...(await examSize(e.id, db)) }))),
    modules: course.modules.map((m) => ({ id: m.id, title: m.title, lessons: m._count.lessons })),
  };
}

export async function savePlacement(actorUserId: string, courseId: string, raw: unknown, db: PrismaClient = prisma): Promise<void> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const parsed = Input.safeParse(raw);
  if (!parsed.success) throw new PlacementError("validation_failed");
  const { examId, minScores } = parsed.data;
  const exam = await db.exam.findFirst({ where: { ...usableExam(courseId), ownerContentItemId: null, id: examId }, select: { id: true } });
  if (!exam) throw new PlacementError("exam_not_usable");
  const problem = placementScoreProblem(minScores, (await loadScoringPlan(examId, db)).totalPoints);
  if (problem) throw new PlacementError(problem);
  const modules = new Set((await db.module.findMany({ where: { courseId }, select: { id: true } })).map((m) => m.id));
  // Chương vừa bị xoá ở tab khác thì bỏ qua, không bắt người dạy nhập lại cả trang.
  const moduleLevels = Object.fromEntries(Object.entries(parsed.data.moduleLevels).filter(([id]) => modules.has(id)));
  await db.$transaction(async (tx) => {
    await tx.coursePlacement.upsert({ where: { courseId }, create: { courseId, examId, minScores, moduleLevels }, update: { examId, minScores, moduleLevels } });
    await emitEvent(actorUserId, LearningEventType.CoursePlacementConfigured, { courseId, examId }, { courseId }, tx);
  });
}

export async function removePlacement(actorUserId: string, courseId: string, db: PrismaClient = prisma): Promise<void> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const p = await db.coursePlacement.findUnique({ where: { courseId }, select: { examId: true } });
  if (!p) return;
  await db.$transaction(async (tx) => {
    await tx.coursePlacement.deleteMany({ where: { courseId } });
    await emitEvent(actorUserId, LearningEventType.CoursePlacementRemoved, { courseId, examId: p.examId }, { courseId }, tx);
  });
}

/** `waiting`: đã nộp nhưng còn câu chờ chấm, hoặc lượt bị gắn cờ. */
export interface PlacementResult {
  state: "todo" | "doing" | "waiting" | "done";
  attemptId: string | null;
  score: number | null;
  totalPoints: number;
  level: PlacementLevel | null;
  retakeOpen: boolean;
}

async function resultsFor(cfg: Config, userIds: string[], db: PrismaClient): Promise<Map<string, PlacementResult>> {
  const [attempts, retakes, plan] = await Promise.all([
    db.examAttempt.findMany({ where: { examId: cfg.examId, userId: { in: userIds } }, orderBy: { startedAt: "desc" }, select: { id: true, userId: true, status: true, score: true, startedAt: true } }),
    db.coursePlacementRetake.findMany({ where: { placementId: cfg.id, userId: { in: userIds } } }),
    loadScoringPlan(cfg.examId, db),
  ]);
  return new Map(
    userIds.map((userId) => {
      const last = attempts.find((a) => a.userId === userId);
      const grant = retakes.find((r) => r.userId === userId);
      const graded = last?.status === "graded" && last.score !== null;
      return [
        userId,
        {
          state: !last ? "todo" : last.status === "in_progress" ? "doing" : graded ? "done" : "waiting",
          attemptId: last?.id ?? null,
          score: graded ? last.score : null,
          totalPoints: plan.totalPoints,
          level: graded ? placementLevelFor(last.score!, cfg.minScores) : null,
          retakeOpen: !!last && last.status !== "in_progress" && !!grant && grant.grantedAt > last.startedAt,
        },
      ];
    }),
  );
}

/** Kết quả đầu vào của các học viên. KHÔNG tự kiểm quyền: người gọi đã lọc theo lớp được xem. Khoá chưa đặt đề đầu vào → null. */
export async function placementResultsFor(courseId: string, userIds: string[], db: PrismaClient = prisma): Promise<Map<string, PlacementResult> | null> {
  const p = await db.coursePlacement.findUnique({ where: { courseId } });
  return p && resultsFor(toConfig(p), userIds, db);
}

export interface LearnerPlacement extends PlacementResult {
  examId: string;
  questions: number;
  minutes: number;
  /** Bài hợp trình độ, theo thứ tự khoá; chỉ bài mở được. */
  lessons: Array<{ id: string; title: string }>;
}

/** Thẻ kiểm tra đầu vào trên trang khoá của chính học viên. Null: khoá không có, hoặc đề đang không mở mà học viên chưa làm. */
export async function getLearnerPlacement(userId: string, courseId: string, db: PrismaClient = prisma): Promise<LearnerPlacement | null> {
  const p = await db.coursePlacement.findUnique({ where: { courseId }, include: { exam: { select: { status: true, mockMode: true, allowMock: true } } } });
  if (!p || !(await isUserEnrolled(userId, courseId, db))) return null;
  const cfg = toConfig(p);
  const [results, size] = await Promise.all([resultsFor(cfg, [userId], db), examSize(cfg.examId, db)]);
  const r = results.get(userId)!;
  const open = p.exam.status === "published" && p.exam.mockMode && p.exam.allowMock;
  if (!open && r.state === "todo") return null;
  const moduleIds = Object.entries(cfg.moduleLevels).filter(([, l]) => l === r.level).map(([id]) => id);
  const lessons = r.level
    ? await db.lesson.findMany({
        where: { isHidden: false, isLocked: false, module: { courseId, id: { in: moduleIds }, isHidden: false, isLocked: false } },
        orderBy: [{ module: { orderIndex: "asc" } }, { orderIndex: "asc" }],
        select: { id: true, title: true },
      })
    : [];
  return { ...r, retakeOpen: r.retakeOpen && open, examId: cfg.examId, questions: size.questions, minutes: size.minutes, lessons };
}

/** Cho một học viên làm lại đúng một lượt. Quyền theo lớp như trang kết quả. */
export async function grantPlacementRetake(actorUserId: string, courseId: string, learnerUserId: string, db: PrismaClient = prisma): Promise<void> {
  const { sections } = await viewableSections(actorUserId, courseId, db);
  const enrolled = await db.enrollment.findFirst({
    where: { courseId, userId: learnerUserId, sectionId: { in: sections.map((s) => s.id) }, status: { in: ["active", "completed"] } },
    select: { userId: true },
  });
  const placement = await db.coursePlacement.findUnique({ where: { courseId } });
  if (!enrolled || !placement) throw new PlacementError("not_found");
  const r = (await resultsFor(toConfig(placement), [learnerUserId], db)).get(learnerUserId)!;
  if (r.state === "todo" || r.state === "doing") throw new PlacementError("nothing_to_retake");
  if (await placementRetakeAllowed(learnerUserId, placement.examId, db)) return; // bấm hai lần: lượt mở trước vẫn còn
  const key = { placementId: placement.id, userId: learnerUserId };
  await db.$transaction(async (tx) => {
    const grantedAt = new Date();
    await tx.coursePlacementRetake.upsert({ where: { placementId_userId: key }, create: { ...key, grantedAt }, update: { grantedAt } });
    await emitEvent(actorUserId, LearningEventType.CoursePlacementRetakeGranted, { courseId, examId: placement.examId, learnerUserId }, { courseId }, tx);
  });
}
