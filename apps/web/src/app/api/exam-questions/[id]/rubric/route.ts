import { NextResponse } from "next/server";
import { setEssayRubric } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { mapExamAiGradeError } from "@/lib/examAiGradeBatchApi";

export const runtime = "nodejs";

/**
 * Lưu rubric (văn bản tự do) của một câu tự luận ngay ở trang chấm. Chỉ đổi `config.rubric` của câu — cùng nơi trình
 * soạn câu hỏi đọc/ghi (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md, AC1).
 */
export async function PUT(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await readJson(req)) as { rubric?: unknown } | null;
  if (typeof body?.rubric !== "string") {
    return NextResponse.json({ error: "validation_failed", details: "rubric" }, { status: 400 });
  }
  try {
    return NextResponse.json(await setEssayRubric(userId, params.id, body.rubric));
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}
