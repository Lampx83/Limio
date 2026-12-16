import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/session";
import { prisma } from "@feedbackme/db";
import { ensureSlideJoinCodes, startOrResumeLiveSession } from "@feedbackme/core-lms";

/**
 * POST /api/instructor/limio-live/decks/[deckId]/present
 * Start presenting this deck — resumes the caller's still-open run if any.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ deckId: string }> }) {
  const params = await props.params;
  try {
    const userId = await requireFeature("limio_live.access");
    if (!userId) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const session = await startOrResumeLiveSession(params.deckId, userId, prisma);
    // Mỗi slide tương tác một mã (QR riêng); slide nội dung không có.
    const slideJoinCodes = await ensureSlideJoinCodes(session.id, userId, prisma);
    return NextResponse.json({ ...session, slideJoinCodes });
  } catch (error) {
    console.error("[Limio-Live Present API - POST]", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("Not authorized") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
