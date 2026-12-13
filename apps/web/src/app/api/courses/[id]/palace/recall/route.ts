import { NextResponse } from "next/server";
import { recordPalaceRecall } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = { validation_failed: 400, not_enrolled: 403, not_in_palace: 404 };

/** «Nhà 3D của Rosie»: người đăng nhập tự đánh giá nhớ hay quên một bức tranh của CHÍNH mình. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = ((await readJson(req)) ?? {}) as Record<string, unknown>;
  try {
    await recordPalaceRecall(userId, params.id, { itemId: body.itemId, remembered: body.remembered, recallId: body.recallId });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as { name?: string; code?: string };
    if (err?.name === "PalaceError" && err.code && STATUS[err.code]) return NextResponse.json({ error: err.code }, { status: STATUS[err.code] });
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
