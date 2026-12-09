/**
 * Lấy câu điểm danh từ quiz trong bài học (hàm đọc và hàm đổi dạng). Câu quiz lưu theo option, câu điểm danh dùng cấu hình của đề thi
 * (cùng bộ chấm và trình làm bài), nên phải đổi dạng lúc chụp vào phiên. Cách chấm sau khi đổi phải khớp `quizzes/grading.ts`.
 */
import type { ExamQuestionType, Prisma, QuestionType } from "@feedbackme/db";
import { configSchemaForType } from "../../exam/schemas";
import type { DbClient } from "../../auth/tokens";
import { QrAttendanceError } from "./errors";
import type { QrQuestion } from "./questions";

export interface QuizSourceQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  points: number;
  extra: unknown;
  options: Array<{ id: string; label: string; isCorrect: boolean; orderIndex: number; extra: unknown }>;
}

export interface QrQuizSummary {
  id: string;
  title: string;
  lessonTitle: string;
  hidden: boolean;
  questionCount: number;
  /** Giờ làm bài của quiz chia cho mọi câu của nó (kể cả tự luận); trống khi quiz không giới hạn giờ. */
  secPerQuestion: number | null;
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function toExamShape(q: QuizSourceQuestion): { type: ExamQuestionType; config: unknown } | null {
  const options = [...q.options].sort((a, b) => a.orderIndex - b.orderIndex);
  const extra = record(q.extra);
  // Màn làm bài điểm danh không phát audio: câu nghe thiếu audio là câu không trả lời được.
  if (typeof extra.audioUrl === "string" && extra.audioUrl.trim()) return null;
  const choices = options.map((o) => ({ id: o.id, label: o.label, isCorrect: o.isCorrect }));
  switch (q.type) {
    case "mcq":
    case "true_false":
      return { type: choices.filter((o) => o.isCorrect).length > 1 ? "multi" : "mcq", config: { options: choices } };
    case "multi":
      return { type: "multi", config: { options: choices } };
    case "fill_in":
      return { type: "gap_fill", config: { blanks: [{ id: "b1", acceptedAnswers: options.filter((o) => o.isCorrect).map((o) => o.label) }] } };
    case "ordering":
      // Bộ chấm điểm danh chỉ nhận một thứ tự đúng.
      if (Array.isArray(extra.altSequences) && extra.altSequences.length > 0) return null;
      return { type: "ordering", config: { items: options.map((o) => ({ id: o.id, label: o.label })) } };
    case "matching": {
      const side = (name: "left" | "right") => options.filter((o) => record(o.extra).side === name);
      const rights = side("right");
      const pairs = side("left").map((l) => {
        const key = record(l.extra).pairKey;
        return { id: l.id, left: l.label, right: rights.find((r) => record(r.extra).pairKey === key)?.label };
      });
      return { type: "matching", config: { pairs } };
    }
    case "numerical":
      return { type: "numerical", config: { expected: extra.expected, tolerance: typeof extra.tolerance === "number" ? extra.tolerance : 0 } };
    case "drag_drop_fill":
      return {
        type: "drag_drop_fill",
        config: {
          tokens: options.map((o) => {
            const index = record(o.extra).blankIndex;
            return { id: o.id, label: o.label, blankIndex: typeof index === "number" && index >= 1 ? index : null };
          }),
        },
      };
    default:
      return null; // tự luận, trả lời ngắn: không chấm tự động khớp được
  }
}

/** `null` khi câu không dùng được cho điểm danh. */
export function quizQuestionToQr(q: QuizSourceQuestion): QrQuestion | null {
  const shape = toExamShape(q);
  if (!shape) return null;
  const parsed = configSchemaForType(shape.type).safeParse(shape.config);
  if (!parsed.success) return null;
  return { id: q.id, type: shape.type, prompt: q.prompt, config: parsed.data, points: q.points, bankQuestionId: null };
}

const QUESTION_SELECT = {
  id: true,
  type: true,
  prompt: true,
  points: true,
  extra: true,
  options: { orderBy: { orderIndex: "asc" }, select: { id: true, label: true, isCorrect: true, orderIndex: true, extra: true } },
} satisfies Prisma.QuizQuestionSelect;

/** Quiz gắn bài học của khoá; bỏ quiz trong video và quiz nhiệm vụ Đấu trường. */
const lessonQuizWhere = (courseId: string): Prisma.QuizWhereInput => ({
  lesson: { module: { courseId } },
  cuepointOnly: false,
  tournamentMissionId: null,
});

/** Quyền đã kiểm ở `assertQrSection`: ai mở được điểm danh cho lớp đều có tên trong khoá hoặc quản lý khoá. */
export async function listLessonQuizzes(courseId: string, db: DbClient): Promise<QrQuizSummary[]> {
  const rows = await db.quiz.findMany({
    where: lessonQuizWhere(courseId),
    orderBy: [{ lesson: { module: { orderIndex: "asc" } } }, { lesson: { orderIndex: "asc" } }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      isHidden: true,
      timeLimitSec: true,
      lesson: { select: { title: true } },
      _count: { select: { questions: true } },
      questions: { where: { type: { notIn: ["essay", "short_answer"] } }, select: { id: true } },
    },
  });
  return rows
    .filter((r) => r.questions.length > 0)
    .map((r) => ({
      id: r.id,
      title: r.title,
      lessonTitle: r.lesson!.title,
      hidden: r.isHidden,
      questionCount: r.questions.length,
      secPerQuestion: r.timeLimitSec ? Math.max(1, Math.round(r.timeLimitSec / r._count.questions)) : null,
    }));
}

export async function loadLessonQuizQuestions(courseId: string, quizId: string, db: DbClient): Promise<{ questions: QrQuestion[]; skipped: number }> {
  const quiz = await db.quiz.findFirst({
    where: { AND: [{ id: quizId }, lessonQuizWhere(courseId)] },
    select: { questions: { orderBy: { orderIndex: "asc" }, select: QUESTION_SELECT } },
  });
  if (!quiz) throw new QrAttendanceError("quiz_not_found");
  const questions = quiz.questions.map(quizQuestionToQr).filter((q): q is QrQuestion => q !== null);
  return { questions, skipped: quiz.questions.length - questions.length };
}

/** Chụp câu từ quiz theo đúng thứ tự chọn. */
export async function snapshotQuizQuestions(courseId: string, ids: string[], db: DbClient): Promise<QrQuestion[]> {
  if (ids.length === 0) return [];
  const rows = await db.quizQuestion.findMany({ where: { id: { in: ids }, quiz: lessonQuizWhere(courseId) }, select: QUESTION_SELECT });
  if (rows.length !== ids.length) throw new QrAttendanceError("quiz_not_found");
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const q = quizQuestionToQr(byId.get(id)!);
    if (!q) throw new QrAttendanceError("validation_failed", "question_not_allowed");
    return q;
  });
}
