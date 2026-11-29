import { prisma, type PrismaClient } from "@feedbackme/db";
import { isUserEnrolled } from "../learning/enroll";
import { gradeAnswer } from "./grading";
import { optionsForReview, questionMetaForReview, seededShuffleOrdering } from "./attempts";
import { QuizError } from "./types";

/**
 * Ôn lại câu làm sai (docs/tieu-chi/on-lai-cau-sai.md): dựng MỘT câu của Quiz cho học viên làm lại và CHẤM đáp án.
 * Lịch ôn nằm ở core-feedback (`questionReview.ts`); hai module không import nhau nên `apps/web` gọi cả hai.
 *
 * Câu hỏi trả về cùng hình dạng với `getAttemptForLearner` (không có `isCorrect`, không có `expected/tolerance/acceptedRegexes`),
 * để dùng lại được các ô nhập của trình làm quiz. Đáp án đúng chỉ trả về SAU khi học viên đã gửi câu trả lời.
 */

/** Dạng câu chấm tự động được — phải khớp `REVIEWABLE_QUESTION_TYPES` của core-feedback. */
const REVIEWABLE = new Set(["mcq", "true_false", "fill_in", "ordering", "matching", "numerical", "drag_drop_fill"]);

async function loadReviewable(userId: string, questionId: string, db: PrismaClient) {
  const q = await db.quizQuestion.findUnique({
    where: { id: questionId },
    include: {
      quiz: { select: { id: true, title: true, courseId: true, isHidden: true } },
      options: { orderBy: { orderIndex: "asc" }, include: { misconception: { select: { code: true } } } },
    },
  });
  if (!q) throw new QuizError("question_not_found");
  const courseId = q.quiz.courseId;
  if (!courseId || q.quiz.isHidden || !REVIEWABLE.has(q.type)) throw new QuizError("question_not_found");
  if (!(await isUserEnrolled(userId, courseId, db))) throw new QuizError("not_enrolled");
  return { q, courseId };
}

export async function getQuestionForReview(userId: string, questionId: string, db: PrismaClient = prisma) {
  const { q, courseId } = await loadReviewable(userId, questionId, db);

  let extra = q.extra as Record<string, unknown> | null;
  if (q.type === "numerical" && extra) {
    const { expected: _e, tolerance: _t, ...rest } = extra;
    extra = Object.keys(rest).length > 0 ? rest : null;
  }
  if (extra && "acceptedRegexes" in extra) {
    const { acceptedRegexes: _r, ...rest } = extra;
    extra = Object.keys(rest).length > 0 ? rest : null;
  }

  let options = q.options;
  // Ordering: orderIndex là thứ tự đúng nên phải xáo, cố định theo (người, câu) để tải lại không bị nhảy.
  if (q.type === "ordering" && options.length > 1) options = seededShuffleOrdering(options, `review:${userId}:${q.id}`);
  const isSingleAnswer = q.type === "mcq" && options.filter((o) => o.isCorrect).length === 1;

  return {
    courseId,
    quizTitle: q.quiz.title,
    question: {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      orderIndex: q.orderIndex,
      extra,
      isSingleAnswer,
      options: options.map((o) => ({ id: o.id, label: o.label, orderIndex: o.orderIndex, extra: o.extra as Record<string, unknown> | null })),
    },
  };
}

/** Chấm một câu trả lời cho lượt ôn. Chỉ gọi sau khi đã có đáp án của học viên — kết quả chứa đáp án đúng. */
export async function checkReviewAnswer(userId: string, questionId: string, response: unknown, db: PrismaClient = prisma) {
  const { q, courseId } = await loadReviewable(userId, questionId, db);
  const ev = gradeAnswer(q, response);
  return {
    courseId,
    isCorrect: ev.isCorrect,
    explanation: q.explanation,
    type: q.type,
    options: optionsForReview(q.options),
    meta: questionMetaForReview(q.extra),
  };
}
