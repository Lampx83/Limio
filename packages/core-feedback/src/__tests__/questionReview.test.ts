import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import {
  QUESTION_REVIEW_SESSION_LIMIT,
  QuestionReviewError,
  getQuestionReviewDueCount,
  getQuestionReviewSchedule,
  getQuestionReviewQueue,
  recordQuestionReview,
  syncQuestionReviewQueue,
} from "../questionReview";
import { vnDayStart } from "../flashcardSrs";

/** docs/tieu-chi/on-lai-cau-sai.md — AC1–AC9 của lõi hàng đợi và lịch ôn câu sai. */

const DAY = 24 * 60 * 60 * 1000;
// 15:00 giờ VN ngày 03/10/2026.
const NOW = new Date("2026-10-03T08:00:00Z");
const TODAY0 = vnDayStart(NOW);

let seq = 0;

interface QSpec {
  type?: string;
  quizOver?: Record<string, unknown>;
}
interface Fx {
  userId: string;
  courseId: string;
  quizId: string;
  questions: string[];
}

async function fx(
  qs: QSpec[],
  opts: { enroll?: boolean; noCourse?: boolean; userId?: string; courseId?: string } = {},
): Promise<Fx> {
  const n = ++seq;
  const course = opts.courseId
    ? { id: opts.courseId }
    : await prisma.course.create({ data: { slug: `qr-${Date.now()}-${n}`, title: "HSK 4", description: "x" } });
  const user = opts.userId
    ? { id: opts.userId }
    : await prisma.user.create({ data: { email: `qr-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: `HV ${n}` } });
  if (opts.enroll ?? true) {
    const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
    await prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1 } });
  }
  const quiz = await prisma.quiz.create({
    data: { courseId: opts.noCourse ? null : course.id, title: "Tự kiểm tra · Bài 1", ...(qs[0]?.quizOver ?? {}) } as never,
  });
  const questions: string[] = [];
  for (let i = 0; i < qs.length; i++) {
    const q = await prisma.quizQuestion.create({
      data: { quizId: quiz.id, type: (qs[i]!.type ?? "mcq") as "mcq", prompt: `Câu ${i + 1}`, orderIndex: i },
    });
    questions.push(q.id);
  }
  return { userId: user.id, courseId: course.id, quizId: quiz.id, questions };
}

/** Một lượt đã nộp lúc `at`, mỗi phần tử của `answers` là kết quả của câu cùng chỉ số (true = đúng, null = bỏ qua). */
async function attempt(
  f: Fx,
  at: Date,
  answers: Array<boolean | null>,
  opts: { status?: "submitted" | "in_progress"; needsGrading?: boolean } = {},
) {
  const status = opts.status ?? "submitted";
  const a = await prisma.quizAttempt.create({
    data: { quizId: f.quizId, userId: f.userId, status, startedAt: at, submittedAt: status === "submitted" ? at : null },
  });
  for (let i = 0; i < answers.length; i++) {
    const ok = answers[i];
    if (ok === null || ok === undefined) continue;
    await prisma.answerResponse.create({
      data: {
        attemptId: a.id, questionId: f.questions[i]!, response: [], isCorrect: ok,
        needsGrading: opts.needsGrading ?? false, responseTimeMs: 1000, answeredAt: at,
      },
    });
  }
  return a;
}

const stateOf = (f: Fx, i: number) =>
  prisma.questionReviewState.findUnique({ where: { userId_questionId: { userId: f.userId, questionId: f.questions[i]! } } });

describe("syncQuestionReviewQueue — nạp câu sai (AC1–AC4)", () => {
  it("AC1: câu sai vào hàng đợi với hạn đầu ngày hôm sau (VN), câu đúng thì không", async () => {
    const f = await fx([{}, {}]);
    const submitted = new Date(NOW.getTime() - 2 * 60 * 60 * 1000); // 13:00 VN hôm nay
    await attempt(f, submitted, [false, true]);
    expect(await syncQuestionReviewQueue(f.userId, NOW)).toBe(1);
    const s = await stateOf(f, 0);
    expect(s).toMatchObject({ intervalDays: 1, repetitions: 0, lapses: 0, courseId: f.courseId, lastReviewedAt: null });
    expect(s!.dueAt.getTime()).toBe(TODAY0.getTime() + DAY);
    expect(s!.introducedAt.getTime()).toBe(submitted.getTime());
    expect(await stateOf(f, 1)).toBeNull();
  });

  it("AC2: lần làm gần nhất quyết định (sai→đúng không vào; đúng→sai vào)", async () => {
    const f = await fx([{}, {}]);
    await attempt(f, new Date(NOW.getTime() - 3 * DAY), [false, true]);
    await attempt(f, new Date(NOW.getTime() - 1 * DAY), [true, false]);
    await syncQuestionReviewQueue(f.userId, NOW);
    expect(await stateOf(f, 0)).toBeNull();
    expect(await stateOf(f, 1)).not.toBeNull();
  });

  it("AC3: bỏ qua essay/short_answer/multi, lượt chưa nộp, câu chờ chấm, khoá không ghi danh, quiz không thuộc khoá, quiz ẩn", async () => {
    const t = new Date(NOW.getTime() - DAY);
    const types = await fx([{ type: "essay" }, { type: "short_answer" }, { type: "multi" }]);
    await attempt(types, t, [false, false, false]);
    expect(await syncQuestionReviewQueue(types.userId, NOW)).toBe(0);

    const open = await fx([{}]);
    await attempt(open, t, [false], { status: "in_progress" });
    expect(await syncQuestionReviewQueue(open.userId, NOW)).toBe(0);

    const pending = await fx([{}]);
    await attempt(pending, t, [false], { needsGrading: true });
    expect(await syncQuestionReviewQueue(pending.userId, NOW)).toBe(0);

    const notEnrolled = await fx([{}], { enroll: false });
    await attempt(notEnrolled, t, [false]);
    expect(await syncQuestionReviewQueue(notEnrolled.userId, NOW)).toBe(0);

    const standalone = await fx([{}], { noCourse: true });
    await attempt(standalone, t, [false]);
    expect(await syncQuestionReviewQueue(standalone.userId, NOW)).toBe(0);

    const hidden = await fx([{ quizOver: { isHidden: true } }]);
    await attempt(hidden, t, [false]);
    expect(await syncQuestionReviewQueue(hidden.userId, NOW)).toBe(0);
  });

  it("AC3: chỉ lấy lượt trong 30 ngày", async () => {
    const f = await fx([{}]);
    await attempt(f, new Date(NOW.getTime() - 40 * DAY), [false]);
    expect(await syncQuestionReviewQueue(f.userId, NOW)).toBe(0);
  });

  it("AC4: nạp lặp lại không nhân đôi và không đặt lại lịch đã có", async () => {
    const f = await fx([{}]);
    await attempt(f, new Date(NOW.getTime() - 2 * DAY), [false]);
    await syncQuestionReviewQueue(f.userId, NOW);
    const reviewId = randomUUID();
    await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId }, NOW);
    const before = await stateOf(f, 0);
    // Sai lại trong một lượt quiz mới: vẫn một hàng, lịch ôn không bị đặt lại.
    await attempt(f, new Date(NOW.getTime() - 60 * 1000), [false]);
    expect(await syncQuestionReviewQueue(f.userId, NOW)).toBe(0);
    const after = await stateOf(f, 0);
    expect(after!.dueAt.getTime()).toBe(before!.dueAt.getTime());
    expect(after!.repetitions).toBe(before!.repetitions);
    expect(await prisma.questionReviewState.count({ where: { userId: f.userId } })).toBe(1);
  });
});

describe("getQuestionReviewQueue — hàng đợi đến hạn (AC5)", () => {
  it("chỉ trả câu đến hạn hôm nay, theo hạn tăng dần; dueCount là tổng thật", async () => {
    const f = await fx([{}, {}, {}]);
    // Câu 0 vừa sai hôm qua (hạn hôm nay), câu 1 sai hôm nay (hạn ngày mai), câu 2 sai 5 ngày trước (hạn đã qua).
    await attempt(f, new Date(NOW.getTime() - 5 * DAY), [null, null, false]);
    await attempt(f, new Date(NOW.getTime() - 1 * DAY), [false, null, null]);
    await attempt(f, new Date(NOW.getTime() - 60 * 1000), [null, false, null]);
    const q = await getQuestionReviewQueue(f.userId, { now: NOW });
    expect(q.dueCount).toBe(2);
    expect(q.items.map((i) => i.questionId)).toEqual([f.questions[2], f.questions[0]]);
    expect(q.items.every((i) => i.reviewedCount === 0)).toBe(true);
    expect(await getQuestionReviewDueCount(f.userId, NOW)).toBe(2);
  });

  it(`tối đa ${QUESTION_REVIEW_SESSION_LIMIT} câu mỗi phiên, dueCount vẫn là tổng`, async () => {
    const total = QUESTION_REVIEW_SESSION_LIMIT + 3;
    const f = await fx(Array.from({ length: total }, () => ({})));
    await attempt(f, new Date(NOW.getTime() - 2 * DAY), Array(total).fill(false));
    const q = await getQuestionReviewQueue(f.userId, { now: NOW });
    expect(q.items).toHaveLength(QUESTION_REVIEW_SESSION_LIMIT);
    expect(q.dueCount).toBe(total);
  });

  it("không trả câu của người khác", async () => {
    const a = await fx([{}]);
    const b = await fx([{}]);
    await attempt(a, new Date(NOW.getTime() - 2 * DAY), [false]);
    await attempt(b, new Date(NOW.getTime() - 2 * DAY), [false]);
    const q = await getQuestionReviewQueue(a.userId, { now: NOW });
    expect(q.items.map((i) => i.questionId)).toEqual([a.questions[0]]);
  });
});

describe("recordQuestionReview — lịch và event (AC6, AC8, AC9)", () => {
  async function queued(daysAgo = 2) {
    const f = await fx([{}]);
    await attempt(f, new Date(NOW.getTime() - daysAgo * DAY), [false]);
    await syncQuestionReviewQueue(f.userId, NOW);
    return f;
  }

  it("AC6: đúng → good (repetitions +1, khoảng tăng); sai → về 1 ngày, lapses +1 nếu trước đó đã đúng", async () => {
    const f = await queued();
    const r1 = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId: randomUUID() }, NOW);
    expect(r1).toMatchObject({ duplicate: false, intervalDays: 2, lapses: 0 });
    expect((await stateOf(f, 0))).toMatchObject({ repetitions: 1, lastCorrect: true });
    expect(r1.dueAt.getTime()).toBe(TODAY0.getTime() + 2 * DAY);

    const later = new Date(NOW.getTime() + 2 * DAY);
    const r2 = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId: randomUUID() }, later);
    expect(r2.intervalDays).toBeGreaterThan(2);

    const r3 = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: false, reviewId: randomUUID() }, later);
    expect(r3).toMatchObject({ intervalDays: 1, lapses: 1 });
    expect((await stateOf(f, 0))).toMatchObject({ repetitions: 0, lastCorrect: false });
  });

  it("AC6: sai ngay lần ôn đầu (chưa từng đúng) → 1 ngày, lapses không tăng", async () => {
    const f = await queued();
    const r = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: false, reviewId: randomUUID() }, NOW);
    expect(r).toMatchObject({ intervalDays: 1, lapses: 0 });
  });

  it("AC8: gửi lại cùng reviewId thì không áp lần hai và không thêm event", async () => {
    const f = await queued();
    const reviewId = randomUUID();
    const a = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId }, NOW);
    const b = await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId }, NOW);
    expect(a.duplicate).toBe(false);
    expect(b).toMatchObject({ duplicate: true, intervalDays: a.intervalDays });
    expect((await stateOf(f, 0))!.repetitions).toBe(1);
    const events = await prisma.learningEvent.count({
      where: { userId: f.userId, eventType: LearningEventType.ReviewQuestionAnswered },
    });
    expect(events).toBe(1);
  });

  it("AC9: một event cùng giao dịch, eventKey đúng, payload không mang câu trả lời", async () => {
    const f = await queued();
    const reviewId = randomUUID();
    await recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId }, NOW);
    const ev = await prisma.learningEvent.findUnique({ where: { eventKey: `review.question.answered:${f.userId}:${reviewId}` } });
    expect(ev).toMatchObject({ userId: f.userId, courseId: f.courseId, eventType: "review.question.answered" });
    expect(ev!.payload).toEqual({
      questionId: f.questions[0], quizId: f.quizId, correct: true, intervalDays: 2, reviewId,
    });
  });

  it("từ chối id sai định dạng, câu không có trong hàng đợi, và câu của người khác", async () => {
    const f = await queued();
    const other = await queued();
    await expect(
      recordQuestionReview(f.userId, { questionId: "x", correct: true, reviewId: randomUUID() }, NOW),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      recordQuestionReview(f.userId, { questionId: f.questions[0]!, correct: true, reviewId: "nope" }, NOW),
    ).rejects.toBeInstanceOf(QuestionReviewError);
    await expect(
      recordQuestionReview(f.userId, { questionId: randomUUID(), correct: true, reviewId: randomUUID() }, NOW),
    ).rejects.toMatchObject({ code: "not_in_queue" });
    await expect(
      recordQuestionReview(f.userId, { questionId: other.questions[0]!, correct: true, reviewId: randomUUID() }, NOW),
    ).rejects.toMatchObject({ code: "not_in_queue" });
  });
});

describe("getQuestionReviewSchedule — lịch 7 ngày của một khoá, chung biểu đồ với flashcard", () => {
  it("quá hạn tính vào hôm nay, xếp đúng ngày, ngoài khoảng thì bỏ, chỉ đếm khoá được hỏi", async () => {
    const f = await fx([{}, {}, {}, {}]);
    // Hạn: câu 0 quá hạn (sai 4 ngày trước → hạn 3 ngày trước), câu 1 hôm nay, câu 2 ngày mai, câu 3 sau 9 ngày.
    await attempt(f, new Date(NOW.getTime() - 4 * DAY), [false, null, null, null]);
    await attempt(f, new Date(NOW.getTime() - 1 * DAY), [null, false, null, null]);
    await attempt(f, new Date(NOW.getTime() - 60 * 1000), [null, null, false, null]);
    await syncQuestionReviewQueue(f.userId, NOW);
    await prisma.questionReviewState.create({
      data: { userId: f.userId, courseId: f.courseId, questionId: f.questions[3]!, dueAt: new Date(TODAY0.getTime() + 9 * DAY), introducedAt: NOW },
    });
    const other = await fx([{}], { userId: f.userId });
    await attempt(other, new Date(NOW.getTime() - 2 * DAY), [false]);

    const days = await getQuestionReviewSchedule(f.userId, f.courseId, 7, NOW);
    expect(days).toHaveLength(7);
    expect(days[0]!.dayStart.getTime()).toBe(TODAY0.getTime());
    expect(days.map((d) => d.count)).toEqual([2, 1, 0, 0, 0, 0, 0]);
    const otherDays = await getQuestionReviewSchedule(f.userId, other.courseId, 7, NOW);
    expect(otherDays.reduce((n, d) => n + d.count, 0)).toBe(1);
  });

  it("rời khoá thì câu của khoá đó thôi hiện; vào học lại thì hiện lại", async () => {
    const f = await fx([{}]);
    await attempt(f, new Date(NOW.getTime() - 2 * DAY), [false]);
    await syncQuestionReviewQueue(f.userId, NOW);
    const setStatus = (status: "active" | "dropped" | "refunded" | "completed") =>
      prisma.enrollment.updateMany({ where: { userId: f.userId, courseId: f.courseId }, data: { status } });
    const counts = [];
    for (const status of ["dropped", "refunded", "completed", "active"] as const) {
      await setStatus(status);
      counts.push([await getQuestionReviewDueCount(f.userId, NOW), (await getQuestionReviewQueue(f.userId, { now: NOW })).items.length]);
    }
    expect(counts).toEqual([[0, 0], [0, 0], [1, 1], [1, 1]]);
  });

  it("khoá không ghi danh → toàn số 0; hàng đợi theo khoá chỉ trả câu của khoá đó", async () => {
    const f = await fx([{}]);
    await attempt(f, new Date(NOW.getTime() - 2 * DAY), [false]);
    const stranger = await fx([{}], { enroll: false });
    const none = await getQuestionReviewSchedule(f.userId, stranger.courseId, 7, NOW);
    expect(none.every((d) => d.count === 0)).toBe(true);
    const q = await getQuestionReviewQueue(f.userId, { now: NOW, courseId: stranger.courseId });
    expect(q.items).toEqual([]);
    expect((await getQuestionReviewQueue(f.userId, { now: NOW, courseId: f.courseId })).items).toHaveLength(1);
  });
});
