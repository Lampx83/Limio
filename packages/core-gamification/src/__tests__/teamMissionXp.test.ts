import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { closeReviewWindow, submitMission } from "../customMissionsRuntime";
import { gradeMissionSubmission } from "../tournament";
import { applyTeamMissionXpBackfill, planTeamMissionXpBackfill } from "../missionXpBackfill";

/**
 * Nhiệm vụ nộp chung cả đội: MỖI thành viên nhận đủ XP nhiệm vụ, không chỉ đội trưởng
 * (người đứng tên bài nộp). Sự cố "Hoa ngữ đấu trường" 21/09–21/11/2026.
 */

const REASON = "tournament.mission.completed";
const uniq = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function makeUser(label: string) {
  return prisma.user.create({
    data: { email: `${label}-${uniq()}@e.com`, passwordHash: "x", displayName: label },
  });
}

async function setup(opts: {
  verifyMode: "AUTO_CHECK" | "PEER_REVIEW" | "MANUAL_REVIEW";
  isTeamSubmission?: boolean;
}) {
  const course = await prisma.course.create({
    data: { slug: `tm-${uniq()}`, title: "C", description: "x" },
  });
  const creator = await makeUser("creator");
  const tournament = await prisma.tournament.create({
    data: {
      courseId: course.id,
      creatorId: creator.id,
      title: "T",
      description: "x",
      status: "active",
      teamSize: 4,
      startsAt: new Date(Date.now() - 3600_000),
      endsAt: new Date(Date.now() + 3600_000),
    },
  });
  const mission = await prisma.tournamentMission.create({
    data: {
      tournamentId: tournament.id,
      title: "M",
      description: "x",
      orderIndex: 0,
      points: 1500,
      missionType: "CUSTOM",
      verifyMode: opts.verifyMode,
      isTeamSubmission: opts.isTeamSubmission ?? true,
      autoCheckRule:
        opts.verifyMode === "AUTO_CHECK" ? { type: "url_pattern", config: { regex: "^https://" } } : undefined,
      rubric: [{ id: "q", scale: "pass_fail", weight: 1 }],
      passThreshold: 0.5,
      peerReviewerCount: 1,
      reviewQuorum: 1,
      reviewWindowEndAt: new Date(Date.now() + 3600_000),
      submissionDeadline: new Date(Date.now() + 3600_000),
    },
  });
  const makeTeam = async (name: string) => {
    const captain = await makeUser(`${name}-captain`);
    const member = await makeUser(`${name}-member`);
    const banned = await makeUser(`${name}-banned`);
    const team = await prisma.tournamentTeam.create({
      data: { tournamentId: tournament.id, name, captainId: captain.id, joinCode: uniq() },
    });
    for (const u of [captain, member, banned]) {
      await prisma.tournamentRegistration.create({
        data: {
          tournamentId: tournament.id,
          userId: u.id,
          teamId: team.id,
          disqualifiedAt: u === banned ? new Date() : null,
        },
      });
    }
    return { team, captain, member, banned };
  };
  return { course, tournament, mission, a: await makeTeam("A"), b: await makeTeam("B") };
}

async function missionXp(userId: string) {
  const rows = await prisma.xpTransaction.findMany({ where: { userId, reason: REASON } });
  return rows.map((r) => r.amount);
}

async function courseXp(userId: string, courseId: string) {
  const p = await prisma.userCourseProgress.findUnique({ where: { userId_courseId: { userId, courseId } } });
  return p?.xp ?? 0;
}

describe("XP nhiệm vụ nộp chung cả đội", () => {
  it("PEER_REVIEW: chốt điểm đạt thì đội trưởng và thành viên cùng nhận đủ XP, điểm đội không nhân lên", async () => {
    const s = await setup({ verifyMode: "PEER_REVIEW" });
    const { submissionId } = await submitMission({
      userId: s.a.captain.id,
      missionId: s.mission.id,
      payload: { artifactMarkdown: "bài" },
    });
    await prisma.missionReviewAssignment.create({
      data: {
        submissionId,
        reviewerId: s.b.member.id,
        dueAt: new Date(Date.now() + 3600_000),
        scores: [{ criterionId: "q", score: 1 }],
        completedAt: new Date(),
      },
    });
    await closeReviewWindow(s.mission.id, prisma, { force: true });

    expect(await missionXp(s.a.captain.id)).toEqual([1500]);
    expect(await missionXp(s.a.member.id)).toEqual([1500]);
    expect(await courseXp(s.a.member.id, s.course.id)).toBe(1500);
    expect(await missionXp(s.a.banned.id)).toEqual([]);
    expect(await missionXp(s.b.captain.id)).toEqual([]);
    const ranking = await prisma.tournamentRanking.findFirst({ where: { teamId: s.a.team.id } });
    expect(ranking?.totalPoints).toBe(1500);
  });

  it("AUTO_CHECK: cả đội nhận XP ngay khi bài đạt", async () => {
    const s = await setup({ verifyMode: "AUTO_CHECK" });
    await submitMission({ userId: s.a.captain.id, missionId: s.mission.id, payload: { url: "https://a.vn" } });
    expect(await missionXp(s.a.captain.id)).toEqual([1500]);
    expect(await missionXp(s.a.member.id)).toEqual([1500]);
  });

  it("MANUAL_REVIEW: giảng viên chấm đạt hai lần vẫn chỉ cộng một lần cho mỗi người", async () => {
    const s = await setup({ verifyMode: "MANUAL_REVIEW" });
    const { submissionId } = await submitMission({
      userId: s.a.captain.id,
      missionId: s.mission.id,
      payload: { artifactMarkdown: "bài" },
    });
    await gradeMissionSubmission(submissionId, { passed: true });
    await gradeMissionSubmission(submissionId, { passed: true });
    expect(await missionXp(s.a.captain.id)).toEqual([1500]);
    expect(await missionXp(s.a.member.id)).toEqual([1500]);
    expect(await missionXp(s.a.banned.id)).toEqual([]);
  });

  it("nhiệm vụ nộp riêng trong giải theo đội: chỉ người nộp nhận XP", async () => {
    const s = await setup({ verifyMode: "AUTO_CHECK", isTeamSubmission: false });
    await submitMission({ userId: s.a.member.id, missionId: s.mission.id, payload: { url: "https://a.vn" } });
    expect(await missionXp(s.a.member.id)).toEqual([1500]);
    expect(await missionXp(s.a.captain.id)).toEqual([]);
  });
});

describe("cộng bù XP nhiệm vụ cho thành viên đội", () => {
  /** Dựng lại hiện trạng cũ: bài đã đạt từ 10 ngày trước, chỉ đội trưởng có XP. */
  async function legacyState() {
    const s = await setup({ verifyMode: "MANUAL_REVIEW" });
    const { submissionId } = await submitMission({
      userId: s.a.captain.id,
      missionId: s.mission.id,
      payload: { artifactMarkdown: "bài" },
    });
    const verifiedAt = new Date(Date.now() - 10 * 86400_000);
    await prisma.missionSubmission.update({ where: { id: submissionId }, data: { status: "passed", verifiedAt } });
    await prisma.xpTransaction.create({
      data: {
        userId: s.a.captain.id,
        courseId: s.course.id,
        amount: 1500,
        reason: REASON,
        sourceId: `mission-passed:${submissionId}`,
      },
    });
    return { ...s, submissionId, verifiedAt };
  }
  const backfillRows = () => prisma.xpTransaction.findMany({ where: { reason: "tournament.mission.backfill" } });

  it("liệt kê đúng người thiếu, cộng một lần, ghi nguồn riêng theo ngày bài đạt", async () => {
    const s = await legacyState();
    const plan = await planTeamMissionXpBackfill(s.tournament.id);
    expect(plan.map((r) => [r.userId, r.amount, r.team])).toEqual([[s.a.member.id, 1500, "A"]]);

    const input = {
      tournamentId: s.tournament.id,
      expected: { rows: 1, totalXp: 1500 },
      dating: "original" as const,
    };
    expect(await applyTeamMissionXpBackfill(input)).toEqual({ awarded: 1, totalXp: 1500 });
    const rows = await backfillRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: s.a.member.id, amount: 1500, occurredAt: s.verifiedAt });
    expect(await courseXp(s.a.member.id, s.course.id)).toBe(1500);

    expect(await planTeamMissionXpBackfill(s.tournament.id)).toEqual([]);
    await expect(applyTeamMissionXpBackfill(input)).rejects.toThrow("khác con số đã duyệt");
    expect(await backfillRows()).toHaveLength(1);
  });

  it("danh sách lệch con số đã duyệt thì không cộng cho ai", async () => {
    const s = await legacyState();
    await expect(
      applyTeamMissionXpBackfill({ tournamentId: s.tournament.id, expected: { rows: 2, totalXp: 3000 }, dating: "now" }),
    ).rejects.toThrow("Chưa cộng cho ai");
    expect(await backfillRows()).toEqual([]);
  });

  it("chấm lại bài sau khi cộng bù không cộng thêm XP gốc", async () => {
    const s = await legacyState();
    await applyTeamMissionXpBackfill({ tournamentId: s.tournament.id, expected: { rows: 1, totalXp: 1500 }, dating: "now" });
    await gradeMissionSubmission(s.submissionId, { passed: true });
    expect(await missionXp(s.a.member.id)).toEqual([]);
    expect(await courseXp(s.a.member.id, s.course.id)).toBe(1500);
  });
});
