import { NextResponse } from "next/server";
import { requestStopExamAiGradeBatch } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapExamAiGradeError } from "@/lib/examAiGradeBatchApi";

export const runtime = "nodejs";

/** Dừng lô đang chạy: bài đang chạy xong rồi dừng, bài chưa chạy giữ nguyên. */
export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await requestStopExamAiGradeBatch(userId, params.id));
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}
