import { NextResponse } from "next/server";
import { z } from "zod";
import { submitMission, CustomMissionError } from "@feedbackme/core-gamification";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { sanitizeUrlFields } from "@/lib/safeUrl";

// Trường chứa đường dẫn trong payload bài nộp (mã nguồn, slide, video demo, liên kết cho kiểm tra tự động).
const URL_FIELDS = ["repoUrl", "slidesUrl", "demoVideoUrl", "url"] as const;
const MAX_PAYLOAD_CHARS = 100_000;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Input = z.object({
  payload: z.record(z.unknown()),
  elapsedMsSinceOpen: z.number().int().min(0).optional(),
});

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await readJson(req);
  const parsed = Input.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  // Chỉ nhận liên kết http/https (chặn javascript:, data:...) và giới hạn dung lượng payload.
  if (JSON.stringify(parsed.data.payload).length > MAX_PAYLOAD_CHARS) {
    return NextResponse.json({ error: "validation_failed", details: "payload_too_large" }, { status: 400 });
  }
  const cleaned = sanitizeUrlFields(parsed.data.payload, URL_FIELDS);
  if (!cleaned.ok) {
    return NextResponse.json(
      { error: "validation_failed", details: "invalid_url", field: cleaned.field },
      { status: 400 },
    );
  }
  try {
    const r = await submitMission({
      missionId: params.id,
      userId,
      payload: cleaned.value as never,
      elapsedMsSinceOpen: parsed.data.elapsedMsSinceOpen,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof CustomMissionError) {
      const status =
        e.code === "mission_not_found" || e.code === "submission_not_found"
          ? 404
          : e.code === "not_registered" || e.code === "team_submission_captain_only"
            ? 403
            : e.code === "past_deadline" || e.code === "resubmit_blocked" || e.code === "tournament_not_open"
              ? 409
              : e.code === "speed_run_blocked"
                ? 429
                : 400;
      return NextResponse.json(
        { error: e.code, ...(e.detail ? { detail: e.detail } : {}) },
        { status },
      );
    }
    throw e;
  }
}
