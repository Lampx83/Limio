import { NextResponse } from "next/server";
import { setReviewReminder } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "cache-control": "private, no-store" };

/** POST /api/courses/:id/flashcards/reminder — bật/tắt thư nhắc ôn cho CHÍNH người đăng nhập. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  const body = (await req.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== "boolean") {
    return NextResponse.json({ error: "validation_failed" }, { status: 400, headers: HEADERS });
  }
  try {
    await setReviewReminder(userId, params.id, body.enabled);
    return NextResponse.json({ enabled: body.enabled }, { headers: HEADERS });
  } catch (e) {
    const err = e as { name?: string; code?: string };
    if (err?.name === "FlashcardError" && err.code === "not_enrolled") {
      return NextResponse.json({ error: err.code }, { status: 403, headers: HEADERS });
    }
    console.error("[flashcards/reminder]", e);
    return NextResponse.json({ error: "internal_error" }, { status: 500, headers: HEADERS });
  }
}
