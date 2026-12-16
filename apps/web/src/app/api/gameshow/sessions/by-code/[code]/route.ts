import { prisma } from "@feedbackme/db";
import { activityCap } from "@/lib/planLimit";
import { MAX_PARTICIPANTS_PER_SESSION } from "@/lib/gameshow/constants";

export const runtime = "nodejs";

// Public — participant xem thông tin phòng trước khi nhập tên để join.
export async function GET(_req: Request, props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const gameSession = await prisma.gameSession.findUnique({
    where: { code: params.code.toUpperCase() },
    select: {
      id: true,
      status: true,
      title: true,
      teamModeEnabled: true,
      theme: true,
      maxParticipants: true,
      _count: { select: { participants: true, questions: true } },
      teams: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          colorKey: true,
          _count: { select: { participants: true } },
        },
      },
    },
  });
  if (!gameSession) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json({
    id: gameSession.id,
    status: gameSession.status,
    quizTitle: gameSession.title,
    questionCount: gameSession._count.questions,
    participantCount: gameSession._count.participants,
    maxParticipants: activityCap(gameSession.maxParticipants, MAX_PARTICIPANTS_PER_SESSION),
    teamModeEnabled: gameSession.teamModeEnabled,
    theme: gameSession.theme,
    teams: gameSession.teams.map((t) => ({
      id: t.id,
      name: t.name,
      colorKey: t.colorKey,
      memberCount: t._count.participants,
    })),
  });
}
