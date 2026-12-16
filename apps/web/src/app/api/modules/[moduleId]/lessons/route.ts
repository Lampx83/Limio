import { NextResponse } from "next/server";
import { createLesson } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";

export const runtime = "nodejs";

export async function POST(req: Request, props: { params: Promise<{ moduleId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await readJson(req);
  try {
    const result = await createLesson(userId, params.moduleId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    // Unique-constraint on (moduleId, orderIndex). Surface as 409 instead
    // of leaking 500 — happens on double-click or stale orderIndex.
    if (
      typeof e === "object" &&
      e !== null &&
      (e as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "order_index_taken" },
        { status: 409 },
      );
    }
    console.error("[POST /api/modules/:moduleId/lessons] unexpected", e);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
