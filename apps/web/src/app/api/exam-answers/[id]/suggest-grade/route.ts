import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { suggestForExamAnswer } from "@/lib/examEssayAiSuggest";
import { mapExamAiGradeError } from "@/lib/examAiGradeBatchApi";

export const runtime = "nodejs";

/**
 * Gợi ý điểm bằng AI cho MỘT bài tự luận/trả lời ngắn. Chỉ người sửa được đề. Đi qua `suggestForExamAnswer` — cùng
 * đường với chấm hàng loạt (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md) — nên đề xuất được LƯU lại (tải lại
 * trang vẫn còn) nhưng vẫn không phải điểm: giảng viên xem lại rồi chốt qua `/api/exam-answers/[id]/grade`.
 */
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await suggestForExamAnswer(userId, params.id);
    if (r.kind === "empty") {
      return NextResponse.json({ suggestedScore: 0, reasoning: "Học viên không trả lời.", empty: true });
    }
    if (r.kind === "unreadable") {
      return NextResponse.json({ error: "score_unreadable" }, { status: 502 });
    }
    return NextResponse.json({
      suggestedScore: r.suggestedScore,
      reasoning: r.reasoning,
      hadRubric: r.hadRubric,
      suspectedInstruction: r.suspectedInstruction,
    });
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}
