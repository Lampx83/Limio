import { NextResponse } from "next/server";
import {
  registerForTournament,
  TournamentError,
} from "@feedbackme/core-gamification";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    await registerForTournament(userId, params.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof TournamentError) {
      const status =
        e.code === "tournament_not_found"
          ? 404
          : e.code === "already_registered"
            ? 409
            : 400;
      return NextResponse.json({ error: e.code }, { status });
    }
    throw e;
  }
}
