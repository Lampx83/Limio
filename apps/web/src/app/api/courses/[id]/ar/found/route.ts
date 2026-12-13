import { NextResponse } from "next/server";
import { recordArFind } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = { validation_failed: 400, not_enrolled: 403, not_found: 404 };

/** Ống kính AR: người đăng nhập vừa soi trúng tranh của một thành ngữ. */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = ((await readJson(req)) ?? {}) as Record<string, unknown>;
  try {
    await recordArFind(userId, params.id, { lessonId: body.lessonId, itemId: body.itemId, film: body.film });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const err = e as { name?: string; code?: string };
    if (err?.name === "ArError" && err.code && STATUS[err.code]) return NextResponse.json({ error: err.code }, { status: STATUS[err.code] });
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
