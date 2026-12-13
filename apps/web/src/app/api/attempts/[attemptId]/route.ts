import { NextResponse } from "next/server";
import { getAttemptForLearner } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";

export async function GET(_req: Request, props: { params: Promise<{ attemptId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const data = await getAttemptForLearner(userId, params.attemptId);
    return NextResponse.json(data);
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
