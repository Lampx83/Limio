import { NextResponse } from "next/server";
import { recordOralAiScoreViewed } from "@feedbackme/core-lms";
import { isResearchLogEnabled } from "@/lib/aiCallStore";
import { mapKnownError } from "@/lib/apiHelpers";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";

/** Giảng viên vừa thấy điểm AI trên màn hình chấm (docs/du-lieu-nghien-cuu.md). Tắt đo thì không ghi gì. */
export async function POST(_req: Request, props: { params: Promise<{ attemptId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isResearchLogEnabled()) return new Response(null, { status: 204 });
  try {
    await recordOralAiScoreViewed(userId, params.attemptId);
    return new Response(null, { status: 204 });
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
