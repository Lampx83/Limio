import { prisma, type PrismaClient } from "@feedbackme/db";
import { awardXp } from "./xp";
import { MISSION_XP_BACKFILL_REASON, missionXpSourceId, unpaidMissionXpRecipients } from "./missionXp";

export interface MissionXpBackfillRow {
  submissionId: string;
  round: number;
  team: string;
  userId: string;
  amount: number;
  /** Lúc bài được chốt đạt, cũng là lúc đội trưởng nhận XP gốc. */
  verifiedAt: Date;
}

/** Ai còn thiếu XP của các bài nộp chung đã đạt trong một giải. Chỉ đọc. */
export async function planTeamMissionXpBackfill(
  tournamentId: string,
  db: PrismaClient = prisma,
): Promise<MissionXpBackfillRow[]> {
  const submissions = await db.missionSubmission.findMany({
    where: { status: "passed", mission: { tournamentId, isTeamSubmission: true, points: { gt: 0 } } },
    include: { mission: { include: { tournament: true } } },
    orderBy: [{ mission: { orderIndex: "asc" } }, { verifiedAt: "asc" }],
  });
  const rows: MissionXpBackfillRow[] = [];
  for (const s of submissions) {
    if (!s.mission.tournament.courseId) continue;
    const reg = await db.tournamentRegistration.findUnique({
      where: { tournamentId_userId: { tournamentId, userId: s.userId } },
      select: { team: { select: { name: true } } },
    });
    for (const userId of await unpaidMissionXpRecipients(s, db)) {
      rows.push({
        submissionId: s.id,
        round: s.mission.orderIndex,
        team: reg?.team?.name ?? "",
        userId,
        amount: s.mission.points,
        verifiedAt: s.verifiedAt ?? s.submittedAt,
      });
    }
  }
  return rows;
}

/**
 * Cộng bù thật, ghi nguồn riêng `tournament.mission.backfill`. `expected` là con số người duyệt đã đồng ý:
 * danh sách lúc chạy lệch con số đó thì dừng, không cộng cho ai. Chạy lại không cộng lần hai.
 */
export async function applyTeamMissionXpBackfill(
  input: {
    tournamentId: string;
    expected: { rows: number; totalXp: number };
    /** "original" = ghi sổ theo ngày bài đạt; "now" = theo ngày cộng bù. */
    dating: "original" | "now";
  },
  db: PrismaClient = prisma,
): Promise<{ awarded: number; totalXp: number }> {
  const tournament = await db.tournament.findUniqueOrThrow({ where: { id: input.tournamentId } });
  if (!tournament.courseId) throw new Error("Giải không gắn khoá học nên không cộng XP được.");
  const plan = await planTeamMissionXpBackfill(input.tournamentId, db);
  const planXp = plan.reduce((sum, r) => sum + r.amount, 0);
  if (plan.length !== input.expected.rows || planXp !== input.expected.totalXp) {
    throw new Error(
      `Danh sách hiện tại (${plan.length} dòng, ${planXp} XP) khác con số đã duyệt ` +
        `(${input.expected.rows} dòng, ${input.expected.totalXp} XP). Chưa cộng cho ai.`,
    );
  }
  let awarded = 0;
  let totalXp = 0;
  for (const r of plan) {
    const result = await awardXp(
      {
        userId: r.userId,
        courseId: tournament.courseId,
        amount: r.amount,
        reason: MISSION_XP_BACKFILL_REASON,
        sourceId: missionXpSourceId(r.submissionId),
        occurredAt: input.dating === "original" ? r.verifiedAt : undefined,
        extraEventPayload: { tournamentId: input.tournamentId, backfill: true },
      },
      db,
    );
    if (result.awarded) {
      awarded++;
      totalXp += result.amountGranted;
    }
  }
  return { awarded, totalXp };
}
