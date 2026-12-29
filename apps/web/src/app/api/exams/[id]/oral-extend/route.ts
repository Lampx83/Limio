import { NextResponse } from "next/server";
import { extendOralAttempts } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";
import { recordExtended } from "@/lib/exam-live-bus";

export const runtime = "nodejs";

/** A6 — giảng viên cộng giờ vấn đáp: `{ minutes, attemptId }` cho một người, `{ minutes, all: true }` cho mọi người đang thi. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const actorUserId = await requireUserId();
  if (!actorUserId)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await readJson(req)) as { minutes?: unknown; attemptId?: unknown; all?: unknown } | null;
  // Phải nói rõ phạm vi: thiếu attemptId không được ngầm hiểu là cả lớp.
  const attemptId = typeof body?.attemptId === "string" && body.attemptId ? body.attemptId : undefined;
  if (!attemptId && body?.all !== true)
    return NextResponse.json({ error: "validation_failed" }, { status: 400 });
  try {
    const r = await extendOralAttempts(actorUserId, params.id, {
      minutes: Number(body?.minutes),
      attemptId,
    });
    for (const e of r.extended) {
      // Giờ đã cộng trong DB; Redis hỏng chỉ làm trang Live khác cập nhật chậm.
      await recordExtended(e.attemptId, e.durationSec, e.expiresAt).catch((err) =>
        console.error(`[oral-extend] recordExtended failed for ${e.attemptId}:`, err),
      );
    }
    return NextResponse.json(r);
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
