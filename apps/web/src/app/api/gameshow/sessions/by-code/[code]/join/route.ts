import { z } from "zod";
import { prisma } from "@feedbackme/db";
import { activityCap } from "@/lib/planLimit";
import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/realtime/rateLimit";
import { seedParticipant } from "@/lib/gameshow/bus";
import { isValidAvatarKey, randomAvatarKey } from "@/lib/gameshow/avatars";
import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  MAX_PARTICIPANTS_PER_SESSION,
} from "@/lib/gameshow/constants";

export const runtime = "nodejs";

const BodySchema = z.object({
  displayName: z.string().trim().min(DISPLAY_NAME_MIN).max(DISPLAY_NAME_MAX),
  avatarKey: z.string().optional(),
  teamId: z.string().min(1).optional(),
});

export async function POST(req: Request, props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  // Public — không cần đăng nhập (join bằng code, giống InteractiveBoard).
  const session = await auth();
  const userId = session?.user?.id ?? null;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  // Cả hội trường chung Wi-Fi thì chung một IP, nên trần mỗi phút bằng sức chứa tối đa của phòng và tính riêng từng
  // phòng: đủ để cả phòng vào cùng lúc, vẫn chặn được một máy bơm người ảo vào phòng.
  const rl = await rateLimit(`gameshow:join:${params.code.toUpperCase()}:${ip}`, MAX_PARTICIPANTS_PER_SESSION, 60_000);
  if (!rl.ok) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "validation_failed" }, { status: 400 });
  }

  const gameSession = await prisma.gameSession.findUnique({
    where: { code: params.code.toUpperCase() },
    select: {
      id: true,
      status: true,
      teamModeEnabled: true,
      maxParticipants: true,
      _count: { select: { participants: true } },
    },
  });
  if (!gameSession) return Response.json({ error: "not_found" }, { status: 404 });
  if (gameSession.status !== "lobby") {
    return Response.json({ error: "session_already_started" }, { status: 409 });
  }
  if (gameSession._count.participants >= activityCap(gameSession.maxParticipants, MAX_PARTICIPANTS_PER_SESSION)) {
    return Response.json({ error: "room_full" }, { status: 409 });
  }

  let teamId: string | null = null;
  if (gameSession.teamModeEnabled) {
    if (!parsed.data.teamId) {
      return Response.json({ error: "team_required" }, { status: 400 });
    }
    const team = await prisma.gameTeam.findUnique({
      where: { id: parsed.data.teamId },
      select: { id: true, sessionId: true },
    });
    if (!team || team.sessionId !== gameSession.id) {
      return Response.json({ error: "team_not_found" }, { status: 404 });
    }
    teamId = team.id;
  }

  const avatarKey =
    parsed.data.avatarKey && isValidAvatarKey(parsed.data.avatarKey)
      ? parsed.data.avatarKey
      : randomAvatarKey();
  const participantToken = crypto.randomUUID();

  let participant;
  try {
    participant = await prisma.gameParticipant.create({
      data: {
        sessionId: gameSession.id,
        teamId,
        userId,
        displayName: parsed.data.displayName,
        avatarKey,
        participantToken,
      },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return Response.json({ error: "name_taken" }, { status: 409 });
    }
    throw e;
  }

  await seedParticipant(gameSession.id, {
    participantId: participant.id,
    displayName: participant.displayName,
    avatarKey: participant.avatarKey,
    teamId: participant.teamId,
    totalScore: 0,
    streak: 0,
  });

  return Response.json({
    sessionId: gameSession.id,
    participantId: participant.id,
    participantToken: participant.participantToken,
    avatarKey: participant.avatarKey,
    teamId: participant.teamId,
  });
}
