import { NextResponse } from "next/server";
import { ForumError, createThread } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";

export async function POST(req: Request, props: { params: Promise<{ lessonId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await readJson(req);
  try {
    const r = await createThread(userId, params.lessonId, body);
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    if (e instanceof ForumError) {
      const status =
        e.code === "lesson_not_found"
          ? 404
          : e.code === "not_enrolled"
            ? 403
            : 400;
      return NextResponse.json({ error: e.code }, { status });
    }
    throw e;
  }
}
