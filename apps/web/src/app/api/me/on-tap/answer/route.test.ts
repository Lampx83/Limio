import { beforeEach, describe, expect, it, vi } from "vitest";

/** docs/tieu-chi/on-lai-cau-sai.md — POST /api/me/on-tap/answer (AC7, AC8, AC12) */

const requireUserId = vi.fn();
const checkReviewAnswer = vi.fn();
const recordQuestionReview = vi.fn();
vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@feedbackme/core-lms", () => {
  class QuizError extends Error {
    constructor(public code: string) {
      super(code);
    }
  }
  return { QuizError, checkReviewAnswer };
});
vi.mock("@feedbackme/core-feedback", () => {
  class QuestionReviewError extends Error {
    constructor(public code: string) {
      super(code);
      this.name = "QuestionReviewError";
    }
  }
  return { recordQuestionReview, QuestionReviewError };
});

const ME = "11111111-2222-4333-8444-555555555555";
const Q = "dddddddd-1111-4222-8333-444444444444";
const R = "eeeeeeee-1111-4222-8333-444444444444";
const body = { questionId: Q, reviewId: R, response: ["opt"] };
const post = async (b: unknown, raw?: string) => {
  const { POST } = await import("./route");
  return POST(
    new Request("http://x/api/me/on-tap/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: raw ?? JSON.stringify(b),
    }),
  );
};

describe("POST /api/me/on-tap/answer", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue(ME);
    checkReviewAnswer.mockReset().mockResolvedValue({
      isCorrect: true, explanation: "vì", type: "mcq", options: [], meta: { expected: null, tolerance: null },
    });
    recordQuestionReview.mockReset().mockResolvedValue({ duplicate: false, intervalDays: 2, dueAt: new Date("2026-10-05T00:00:00Z") });
  });

  it("chưa đăng nhập → 401, không chấm, không ghi", async () => {
    requireUserId.mockResolvedValue(null);
    expect((await post(body)).status).toBe(401);
    expect(checkReviewAnswer).not.toHaveBeenCalled();
    expect(recordQuestionReview).not.toHaveBeenCalled();
  });

  it("chấm và ghi cho CHÍNH người đăng nhập; kết quả do máy chủ chấm đưa vào lịch", async () => {
    const res = await post({ ...body, userId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", isCorrect: false, correct: false });
    expect(res.status).toBe(200);
    expect(checkReviewAnswer).toHaveBeenCalledWith(ME, Q, ["opt"]);
    expect(recordQuestionReview).toHaveBeenCalledWith(ME, { questionId: Q, correct: true, reviewId: R });
    const json = await res.json();
    expect(json).toMatchObject({ isCorrect: true, explanation: "vì", intervalDays: 2, duplicate: false });
  });

  it("thân yêu cầu hỏng hoặc id sai định dạng → 400, không chấm", async () => {
    expect((await post(null, "{không phải json")).status).toBe(400);
    expect((await post({ ...body, questionId: "x" })).status).toBe(400);
    expect((await post({ ...body, reviewId: undefined })).status).toBe(400);
    expect(checkReviewAnswer).not.toHaveBeenCalled();
  });

  it("câu không có trong hàng đợi → 404 và KHÔNG trả đáp án", async () => {
    const { QuestionReviewError } = await import("@feedbackme/core-feedback");
    recordQuestionReview.mockRejectedValue(new QuestionReviewError("not_in_queue"));
    const res = await post(body);
    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).not.toContain("explanation");
    expect(text).not.toContain("options");
  });

  it("không ghi danh → 403; câu không tồn tại → 404; lỗi lạ → 500", async () => {
    const { QuizError } = await import("@feedbackme/core-lms");
    checkReviewAnswer.mockRejectedValueOnce(new QuizError("not_enrolled"));
    expect((await post(body)).status).toBe(403);
    checkReviewAnswer.mockRejectedValueOnce(new QuizError("question_not_found"));
    expect((await post(body)).status).toBe(404);
    checkReviewAnswer.mockRejectedValueOnce(new Error("boom"));
    expect((await post(body)).status).toBe(500);
  });
});
