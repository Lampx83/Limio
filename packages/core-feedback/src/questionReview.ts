/**
 * Ôn lại câu làm sai theo lịch cách quãng — xem docs/tieu-chi/on-lai-cau-sai.md.
 *
 * Câu của Quiz (kể cả mini-test) mà học viên làm sai ở lần làm gần nhất sẽ vào hàng đợi, ôn lại theo đúng thuật toán
 * của flashcard (`scheduleReview`): chấm tự động nên sai = `again`, đúng = `good`. Hàng đợi được nạp LƯỜI từ
 * `AnswerResponse` (không móc vào route nộp bài; dữ liệu cũ trong 30 ngày tự được nạp).
 *
 * Cố ý KHÔNG chạm `LearnerSkillState` và không cấp XP: ôn lại là tự luyện, không phải bằng chứng kỹ năng mới (giống flashcard).
 * Module này chỉ giữ lịch và phát event; việc dựng câu hỏi và CHẤM đáp án nằm ở core-lms (hai module không import nhau),
 * `apps/web` nối hai bên.
 */

import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { scheduleReview, vnDayStart } from "./flashcardSrs";

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const QUESTION_REVIEW_SESSION_LIMIT = 20;
/** Chỉ nạp câu sai trong khoảng này: tránh một lần đổ cả lịch sử làm bài vào hàng đợi. */
export const QUESTION_REVIEW_BACKFILL_DAYS = 30;
/**
 * Dạng câu chấm tự động được. Không có `essay`/`short_answer` (cần người chấm hoặc mẫu chấm). Không có `multi`: bộ chấm của
 * Quiz chưa có nhánh cho dạng này nên mọi câu `multi` đều bị chấm sai, đưa vào chỉ tạo câu không bao giờ đúng được.
 */
export const REVIEWABLE_QUESTION_TYPES = [
  "mcq",
  "true_false",
  "fill_in",
  "ordering",
  "matching",
  "numerical",
  "drag_drop_fill",
] as const;

export class QuestionReviewError extends Error {
  readonly name = "QuestionReviewError";
  constructor(public readonly code: "validation_failed" | "not_in_queue") {
    super(code);
  }
}

export interface QuestionReviewItem {
  questionId: string;
  courseId: string;
  dueAt: Date;
  /** Số lần đã ôn xong (0 = vừa vào hàng đợi, chưa ôn lần nào). */
  reviewedCount: number;
}

export interface QuestionReviewQueue {
  /** Số câu đến hạn thật (có thể nhiều hơn số câu của phiên). */
  dueCount: number;
  items: QuestionReviewItem[];
}

export interface QuestionReviewInput {
  questionId: string;
  correct: boolean;
  /** Id do máy khách sinh cho mỗi lượt; gửi lại cùng id thì không tính hai lần. */
  reviewId: string;
}

export interface QuestionReviewResult {
  duplicate: boolean;
  intervalDays: number;
  dueAt: Date;
  lapses: number;
}

/** Khoá học viên đang học hoặc đã học xong: câu của khoá khác, kể cả khoá đã rời, không vào và không hiện. */
async function enrolledCourseIds(userId: string, db: PrismaClient): Promise<string[]> {
  const rows = await db.enrollment.findMany({ where: { userId, status: { in: ["active", "completed"] } }, select: { courseId: true } });
  return rows.map((r) => r.courseId);
}

/**
 * Nạp câu mà LẦN LÀM GẦN NHẤT của học viên là sai và chưa có trạng thái. Trả số hàng mới tạo.
 * Lặp lại an toàn: không tạo trùng, không đặt lại lịch của câu đã có.
 */
export async function syncQuestionReviewQueue(
  userId: string,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<number> {
  const courseIds = await enrolledCourseIds(userId, db);
  if (courseIds.length === 0) return 0;

  const since = new Date(now.getTime() - QUESTION_REVIEW_BACKFILL_DAYS * DAY_MS);
  const rows = await db.answerResponse.findMany({
    where: {
      attempt: { userId, status: "submitted", submittedAt: { gte: since, lte: now } },
      question: {
        type: { in: [...REVIEWABLE_QUESTION_TYPES] },
        quiz: { courseId: { in: courseIds }, isHidden: false, cuepointOnly: false, tournamentMissionId: null },
      },
    },
    select: {
      questionId: true,
      isCorrect: true,
      needsGrading: true,
      attempt: { select: { submittedAt: true } },
      question: { select: { quiz: { select: { courseId: true } } } },
    },
  });

  // Lần làm gần nhất của mỗi câu.
  const latest = new Map<string, { at: number; wrong: boolean; courseId: string }>();
  for (const r of rows) {
    const at = r.attempt.submittedAt?.getTime();
    const courseId = r.question.quiz.courseId;
    if (at === undefined || !courseId) continue;
    const prev = latest.get(r.questionId);
    if (prev && prev.at >= at) continue;
    latest.set(r.questionId, { at, wrong: !r.isCorrect && !r.needsGrading, courseId });
  }
  const wrongIds = [...latest.entries()].filter(([, v]) => v.wrong).map(([id]) => id);
  if (wrongIds.length === 0) return 0;

  const existing = await db.questionReviewState.findMany({
    where: { userId, questionId: { in: wrongIds } },
    select: { questionId: true },
  });
  const has = new Set(existing.map((e) => e.questionId));
  const data = wrongIds
    .filter((id) => !has.has(id))
    .map((id) => {
      const v = latest.get(id)!;
      const submittedAt = new Date(v.at);
      const s = scheduleReview(null, "again", submittedAt);
      return {
        userId,
        courseId: v.courseId,
        questionId: id,
        easeFactor: s.easeFactor,
        intervalDays: s.intervalDays,
        repetitions: s.repetitions,
        lapses: s.lapses,
        dueAt: s.dueAt,
        introducedAt: submittedAt,
      };
    });
  if (data.length === 0) return 0;
  const res = await db.questionReviewState.createMany({ data, skipDuplicates: true });
  return res.count;
}

/** Điều kiện chung của "câu đến hạn còn ôn được". `courseId` thu hẹp về một khoá (vẫn phải là khoá đang ghi danh). */
async function dueWhere(userId: string, now: Date, db: PrismaClient, courseId?: string) {
  const enrolled = await enrolledCourseIds(userId, db);
  const courseIds = courseId ? enrolled.filter((id) => id === courseId) : enrolled;
  return {
    userId,
    courseId: { in: courseIds },
    dueAt: { lt: new Date(vnDayStart(now).getTime() + DAY_MS) },
    question: { type: { in: [...REVIEWABLE_QUESTION_TYPES] }, quiz: { isHidden: false } },
  };
}

/** Số câu đến hạn hôm nay (giờ VN), KHÔNG nạp thêm — rẻ, dùng cho số đếm trên menu. */
export async function getQuestionReviewDueCount(
  userId: string,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<number> {
  return db.questionReviewState.count({ where: await dueWhere(userId, now, db) });
}

export interface QuestionReviewScheduleDay {
  /** 00:00 giờ Việt Nam của ngày đó. */
  dayStart: Date;
  count: number;
}

/**
 * Lịch ôn câu làm sai của MỘT khoá trong `days` ngày tới (giờ VN), cùng khuôn với `getFlashcardSchedule` để trang "Lịch ôn tập"
 * vẽ chung một biểu đồ: câu quá hạn tính vào hôm nay, câu đến hạn xa hơn khoảng lịch thì không có trong danh sách. Nạp câu mới sai
 * trước khi đếm. Khoá học viên không ghi danh → toàn số 0.
 */
export async function getQuestionReviewSchedule(
  userId: string,
  courseId: string,
  days = 7,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<QuestionReviewScheduleDay[]> {
  const n = Math.max(1, Math.min(31, Math.floor(days)));
  const today = vnDayStart(now).getTime();
  const out: QuestionReviewScheduleDay[] = Array.from({ length: n }, (_, i) => ({ dayStart: new Date(today + i * DAY_MS), count: 0 }));
  await syncQuestionReviewQueue(userId, now, db);
  const where = await dueWhere(userId, now, db, courseId);
  const rows = await db.questionReviewState.findMany({
    where: { ...where, dueAt: { lt: new Date(today + n * DAY_MS) } },
    select: { dueAt: true },
  });
  for (const r of rows) {
    const idx = Math.floor((vnDayStart(r.dueAt).getTime() - today) / DAY_MS);
    out[idx < 0 ? 0 : idx]!.count += 1;
  }
  return out;
}

/** Nạp rồi lấy phiên ôn: câu đến hạn theo hạn tăng dần, tối đa `limit` (mặc định 20). */
export async function getQuestionReviewQueue(
  userId: string,
  opts: { now?: Date; limit?: number; courseId?: string } = {},
  db: PrismaClient = prisma,
): Promise<QuestionReviewQueue> {
  const now = opts.now ?? new Date();
  const limit = Math.max(1, Math.min(100, Math.floor(opts.limit ?? QUESTION_REVIEW_SESSION_LIMIT)));
  await syncQuestionReviewQueue(userId, now, db);
  const where = await dueWhere(userId, now, db, opts.courseId);
  const [dueCount, rows] = await Promise.all([
    db.questionReviewState.count({ where }),
    db.questionReviewState.findMany({
      where,
      orderBy: [{ dueAt: "asc" }, { introducedAt: "asc" }],
      take: limit,
      select: { questionId: true, courseId: true, dueAt: true, repetitions: true, lastReviewedAt: true },
    }),
  ]);
  return {
    dueCount,
    items: rows.map((r) => ({
      questionId: r.questionId,
      courseId: r.courseId,
      dueAt: r.dueAt,
      reviewedCount: r.lastReviewedAt ? Math.max(1, r.repetitions) : 0,
    })),
  };
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "P2002";
class RetryReview extends Error {}

/**
 * Ghi một lượt ôn. Đổi lịch và phát `review.question.answered` trong CÙNG giao dịch (§5 nguyên tắc 1).
 * `correct` do máy chủ chấm (core-lms) rồi truyền vào — module này không tin máy khách.
 */
export async function recordQuestionReview(
  userId: string,
  input: QuestionReviewInput,
  now: Date = new Date(),
  db: PrismaClient = prisma,
): Promise<QuestionReviewResult> {
  if (
    typeof input?.correct !== "boolean" ||
    typeof input?.reviewId !== "string" || !UUID.test(input.reviewId) ||
    typeof input?.questionId !== "string" || !UUID.test(input.questionId)
  ) {
    throw new QuestionReviewError("validation_failed");
  }
  const eventKey = `${LearningEventType.ReviewQuestionAnswered}:${userId}:${input.reviewId}`;
  const view = (r: { intervalDays: number; dueAt: Date; lapses: number }, duplicate: boolean): QuestionReviewResult => ({
    duplicate, intervalDays: r.intervalDays, dueAt: r.dueAt, lapses: r.lapses,
  });

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const cur = await tx.questionReviewState.findUnique({
          where: { userId_questionId: { userId, questionId: input.questionId } },
        });
        if (!cur) throw new QuestionReviewError("not_in_queue");
        if (await tx.learningEvent.findUnique({ where: { eventKey }, select: { id: true } })) return view(cur, true);

        const next = scheduleReview(cur, input.correct ? "good" : "again", now);
        const res = await tx.questionReviewState.updateMany({
          // Khoá lạc quan: hai thiết bị ôn cùng một câu cùng lúc thì lượt sau tính lại trên kết quả lượt trước.
          where: { id: cur.id, lastReviewId: cur.lastReviewId },
          data: {
            easeFactor: next.easeFactor, intervalDays: next.intervalDays, repetitions: next.repetitions,
            lapses: next.lapses, dueAt: next.dueAt, lastReviewedAt: now, lastCorrect: input.correct,
            lastReviewId: input.reviewId,
          },
        });
        if (res.count === 0) throw new RetryReview();

        const q = await tx.quizQuestion.findUnique({ where: { id: input.questionId }, select: { quizId: true } });
        await tx.learningEvent.create({
          data: {
            userId,
            courseId: cur.courseId,
            eventType: LearningEventType.ReviewQuestionAnswered,
            eventKey,
            payload: {
              questionId: input.questionId,
              quizId: q?.quizId ?? null,
              correct: input.correct,
              intervalDays: next.intervalDays,
              reviewId: input.reviewId,
            },
          },
        });
        return view(next, false);
      });
    } catch (e) {
      if (e instanceof RetryReview) continue;
      if (isUniqueViolation(e)) continue;
      throw e;
    }
  }
  throw new Error("question review: too much contention");
}
