import { NextResponse } from "next/server";
import { QuizError, checkReviewAnswer } from "@feedbackme/core-lms";
import { recordQuestionReview } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "cache-control": "private, no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS: Record<string, number> = {
  validation_failed: 400,
  not_in_queue: 404,
  question_not_found: 404,
  not_enrolled: 403,
};

/**
 * POST /api/me/on-tap/answer — nộp câu trả lời cho MỘT lượt ôn câu làm sai (docs/tieu-chi/on-lai-cau-sai.md).
 * Máy chủ chấm (core-lms), rồi core-feedback đổi lịch + phát event trong một giao dịch. Chỉ cho CHÍNH người đăng nhập:
 * `userId` trong thân yêu cầu không bao giờ được tin.
 *
 * Quan trọng: đáp án chỉ được trả SAU KHI lượt ôn đã ghi được. Câu không có trong hàng đợi của người này bị từ chối (404) và
 * không lộ đáp án — nếu không, người ghi danh nào cũng dùng route này để dò đáp án quiz chưa từng làm.
 */
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "validation_failed" }, { status: 400, headers: HEADERS });
  }
  const questionId = body.questionId;
  const reviewId = body.reviewId;
  if (typeof questionId !== "string" || !UUID.test(questionId) || typeof reviewId !== "string" || !UUID.test(reviewId)) {
    return NextResponse.json({ error: "validation_failed" }, { status: 400, headers: HEADERS });
  }

  try {
    const checked = await checkReviewAnswer(userId, questionId, body.response);
    const review = await recordQuestionReview(userId, { questionId, correct: checked.isCorrect, reviewId });
    return NextResponse.json(
      {
        duplicate: review.duplicate,
        isCorrect: checked.isCorrect,
        explanation: checked.explanation,
        type: checked.type,
        options: checked.options,
        meta: checked.meta,
        intervalDays: review.intervalDays,
        dueAt: review.dueAt,
      },
      { headers: HEADERS },
    );
  } catch (e) {
    // QuestionReviewError có `name` riêng; QuizError không đặt `name` nên so bằng instanceof (như apiHelpers).
    const err = e as { name?: string; code?: string };
    if ((e instanceof QuizError || err?.name === "QuestionReviewError") && err.code && STATUS[err.code]) {
      return NextResponse.json({ error: err.code }, { status: STATUS[err.code], headers: HEADERS });
    }
    console.error("[on-tap/answer]", e);
    return NextResponse.json({ error: "internal_error" }, { status: 500, headers: HEADERS });
  }
}
