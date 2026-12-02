import { NextResponse } from "next/server";
import { AiTutorError } from "@feedbackme/core-feedback";
import { ExamAiGradeBatchError } from "@feedbackme/core-lms";
import { mapKnownError } from "@/lib/apiHelpers";

const STATUS: Record<ExamAiGradeBatchError["code"], number> = {
  forbidden: 403,
  exam_not_found: 404,
  exam_oral: 409,
  batch_running: 409,
  nothing_to_grade: 409,
  question_not_essay: 409,
};

/**
 * Ánh xạ lỗi của chấm tự luận bằng AI sang JSON: lỗi của lô, lỗi hạn mức AI (429), thiếu cấu hình AI (503), rồi lỗi
 * quen thuộc của core-lms. Trả null nếu không nhận ra (để tầng gọi ném tiếp).
 */
export function mapExamAiGradeError(e: unknown): NextResponse | null {
  if (e instanceof ExamAiGradeBatchError) {
    return NextResponse.json(e.details ? { error: e.code, details: e.details } : { error: e.code }, { status: STATUS[e.code] });
  }
  if (e instanceof AiTutorError) {
    // Hết ví / chạm trần / quá lượt → 429; AI lỗi → 502.
    const status = e.code === "openai_error" ? 502 : 429;
    return NextResponse.json({ error: e.code === "openai_error" ? "llm_failed" : e.code, details: e.details }, { status });
  }
  if ((e as Error)?.message === "openai_not_configured") {
    return NextResponse.json({ error: "openai_not_configured" }, { status: 503 });
  }
  return mapKnownError(e);
}
