import { NextResponse } from "next/server";
import { tournamentTick } from "@feedbackme/core-gamification";

export const runtime = "nodejs";

/**
 * Cron handler — the docker cron sidecar (docker/cron/crontab) calls this
 * every 5 min. Auth via the shared CRON_SECRET bearer header.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;
  if (expected && auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const r = await tournamentTick();
  return NextResponse.json({ ok: true, ...r });
}
