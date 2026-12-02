import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { QuizError } from "../types";
import { checkReviewAnswer, getQuestionForReview } from "../reviewQuestion";

/** docs/tieu-chi/on-lai-cau-sai.md — AC7: dựng câu không lộ đáp án, chấm ở máy chủ, chỉ cho người đã ghi danh. */

let seq = 0;

async function fx(opts: { type?: "mcq" | "numerical" | "essay"; enroll?: boolean; hidden?: boolean } = {}) {
  const n = ++seq;
  const course = await prisma.course.create({ data: { slug: `rq-${Date.now()}-${n}`, title: "HSK 4", description: "x" } });
  const user = await prisma.user.create({ data: { email: `rq-${Date.now()}-${n}@e.com`, passwordHash: "x", displayName: "HV" } });
  if (opts.enroll ?? true) {
    const section = await prisma.courseSection.create({ data: { courseId: course.id, name: "Lớp" } });
    await prisma.enrollment.create({ data: { userId: user.id, courseId: course.id, sectionId: section.id, courseVersion: 1 } });
  }
  const quiz = await prisma.quiz.create({ data: { courseId: course.id, title: "Tự kiểm tra", isHidden: opts.hidden ?? false } });
  const type = opts.type ?? "mcq";
  const q = await prisma.quizQuestion.create({
    data: {
      quizId: quiz.id, type, prompt: "Câu hỏi", explanation: "Vì sao đúng", orderIndex: 0,
      extra: type === "numerical" ? { expected: 42, tolerance: 0.5, audioUrl: "/api/lesson-media/audio/x.mp3" } : undefined,
    },
  });
  const a = await prisma.questionOption.create({ data: { questionId: q.id, label: "A", isCorrect: true, orderIndex: 0 } });
  const b = await prisma.questionOption.create({ data: { questionId: q.id, label: "B", isCorrect: false, orderIndex: 1 } });
  return { userId: user.id, questionId: q.id, a: a.id, b: b.id };
}

describe("getQuestionForReview", () => {
  it("không lộ đáp án: không có isCorrect ở phương án, không có expected/tolerance, giữ audioUrl", async () => {
    const f = await fx({ type: "numerical" });
    const r = await getQuestionForReview(f.userId, f.questionId);
    const json = JSON.stringify(r);
    expect(json).not.toContain("isCorrect");
    expect(json).not.toContain("expected");
    expect(json).not.toContain("tolerance");
    expect(json).not.toContain("Vì sao đúng");
    expect(r.question.extra).toEqual({ audioUrl: "/api/lesson-media/audio/x.mp3" });
  });

  it("mcq đúng một đáp án → isSingleAnswer", async () => {
    const f = await fx();
    const r = await getQuestionForReview(f.userId, f.questionId);
    expect(r.question.isSingleAnswer).toBe(true);
    expect(r.question.options.map((o) => o.id).sort()).toEqual([f.a, f.b].sort());
  });

  it("từ chối người không ghi danh, câu essay, quiz ẩn, câu không tồn tại", async () => {
    const stranger = await fx({ enroll: false });
    await expect(getQuestionForReview(stranger.userId, stranger.questionId)).rejects.toMatchObject({ code: "not_enrolled" });
    const essay = await fx({ type: "essay" });
    await expect(getQuestionForReview(essay.userId, essay.questionId)).rejects.toBeInstanceOf(QuizError);
    const hidden = await fx({ hidden: true });
    await expect(getQuestionForReview(hidden.userId, hidden.questionId)).rejects.toMatchObject({ code: "question_not_found" });
    const ok = await fx();
    await expect(getQuestionForReview(ok.userId, "00000000-0000-0000-0000-000000000000")).rejects.toMatchObject({ code: "question_not_found" });
  });
});

describe("checkReviewAnswer", () => {
  it("chấm đúng/sai ở máy chủ và trả đáp án + giải thích", async () => {
    const f = await fx();
    const right = await checkReviewAnswer(f.userId, f.questionId, [f.a]);
    expect(right).toMatchObject({ isCorrect: true, explanation: "Vì sao đúng" });
    expect(right.options.find((o) => o.id === f.a)?.isCorrect).toBe(true);
    const wrong = await checkReviewAnswer(f.userId, f.questionId, [f.b]);
    expect(wrong.isCorrect).toBe(false);
  });

  it("numerical: trả expected/tolerance sau khi trả lời", async () => {
    const f = await fx({ type: "numerical" });
    const r = await checkReviewAnswer(f.userId, f.questionId, 42.3);
    expect(r).toMatchObject({ isCorrect: true, meta: { expected: 42, tolerance: 0.5 } });
  });

  it("người không ghi danh không chấm được (không lộ đáp án)", async () => {
    const f = await fx({ enroll: false });
    await expect(checkReviewAnswer(f.userId, f.questionId, [f.a])).rejects.toMatchObject({ code: "not_enrolled" });
  });
});
