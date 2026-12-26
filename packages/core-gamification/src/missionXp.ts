import { prisma, type PrismaClient } from "@feedbackme/db";
import { awardXp } from "./xp";

/** XP nhiệm vụ cộng tại lúc bài đạt. */
export const MISSION_XP_REASON = "tournament.mission.completed";
/** XP nhiệm vụ cộng bù sau này (sổ XP phân biệt được với XP gốc). */
export const MISSION_XP_BACKFILL_REASON = "tournament.mission.backfill";

export const missionXpSourceId = (submissionId: string) => `mission-passed:${submissionId}`;

export interface MissionXpSubmission {
  id: string;
  userId: string;
  mission: {
    points: number;
    isTeamSubmission: boolean;
    tournament: { id: string; courseId: string | null; teamSize: number };
  };
}

/**
 * Ai được nhận XP của một bài đạt. Bài nộp chung cả đội đứng tên đội trưởng nhưng mỗi thành viên
 * (trừ người bị loại) nhận đủ, giống giải thưởng đội ở distributePrizes(). Bài khác: chỉ người nộp.
 */
export async function missionXpRecipients(
  submission: MissionXpSubmission,
  db: PrismaClient = prisma,
): Promise<string[]> {
  const { isTeamSubmission, tournament } = submission.mission;
  if (!isTeamSubmission || tournament.teamSize <= 1) return [submission.userId];
  const reg = await db.tournamentRegistration.findUnique({
    where: { tournamentId_userId: { tournamentId: tournament.id, userId: submission.userId } },
    select: { teamId: true },
  });
  if (!reg?.teamId) return [submission.userId];
  const members = await db.tournamentRegistration.findMany({
    where: { teamId: reg.teamId, disqualifiedAt: null },
    select: { userId: true },
    orderBy: { registeredAt: "asc" },
  });
  return members.map((m) => m.userId);
}

/** Người nhận chưa có XP của bài này, tính cả XP gốc lẫn XP cộng bù (nên không ai được cộng hai lần). */
export async function unpaidMissionXpRecipients(
  submission: MissionXpSubmission,
  db: PrismaClient = prisma,
): Promise<string[]> {
  const recipients = await missionXpRecipients(submission, db);
  const paid = await db.xpTransaction.findMany({
    where: {
      userId: { in: recipients },
      sourceId: missionXpSourceId(submission.id),
      reason: { in: [MISSION_XP_REASON, MISSION_XP_BACKFILL_REASON] },
    },
    select: { userId: true },
  });
  const paidIds = new Set(paid.map((p) => p.userId));
  return recipients.filter((id) => !paidIds.has(id));
}

/**
 * Cộng XP nhiệm vụ cho mọi người được nhận. Dùng chung cho cả 4 cách chấm; gọi lại không cộng thêm.
 * Giải toàn nền tảng không có khoá thì bỏ qua: XpTransaction.courseId bắt buộc (như distributePrizes()).
 */
export async function awardMissionXp(
  submission: MissionXpSubmission,
  db: PrismaClient = prisma,
): Promise<void> {
  const { points, tournament } = submission.mission;
  if (points <= 0 || !tournament.courseId) return;
  for (const userId of await unpaidMissionXpRecipients(submission, db)) {
    await awardXp(
      {
        userId,
        courseId: tournament.courseId,
        amount: points,
        reason: MISSION_XP_REASON,
        sourceId: missionXpSourceId(submission.id),
      },
      db,
    );
  }
}
