import { NextResponse } from "next/server";
import { applyExamAiSuggestions } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { mapExamAiGradeError } from "@/lib/examAiGradeBatchApi";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IDS = 500;

/**
 * "Chốt theo đề xuất AI" cho các bài giảng viên đã chọn. Ghi điểm THẬT và nhận xét sinh viên sẽ đọc, nên chỉ chạy khi
 * giảng viên đã xác nhận ở giao diện. Đi qua `gradeManualExamAnswer` (cùng kiểm quyền, lịch sử chấm, cập nhật điểm lượt
 * thi và sự kiện). Không có chế độ "AI chấm và chốt luôn".
 */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await readJson(req)) as { answerIds?: unknown } | null;
  const ids = Array.isArray(body?.answerIds) ? body!.answerIds.filter((x): x is string => typeof x === "string") : [];
  if (ids.length === 0 || ids.length > MAX_IDS) {
    return NextResponse.json({ error: "validation_failed", details: "answerIds" }, { status: 400 });
  }
  try {
    return NextResponse.json(await applyExamAiSuggestions(userId, params.id, ids));
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}
