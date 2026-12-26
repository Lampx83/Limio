/**
 * Cộng bù XP nhiệm vụ cho thành viên đội (trước đây chỉ đội trưởng được cộng).
 * Mặc định chỉ liệt kê; ghi thật phải có --apply cùng đúng số dòng và tổng XP đã được duyệt.
 *
 *   pnpm backfill:team-mission-xp -- --tournament <id>
 *   pnpm backfill:team-mission-xp -- --tournament <id> --apply --rows 118 --xp 190000 --dating original|now
 */
import { prisma } from "@feedbackme/db";
import { applyTeamMissionXpBackfill, planTeamMissionXpBackfill } from "../src/missionXpBackfill";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

async function main() {
  const tournamentId = opt("tournament");
  if (!tournamentId) throw new Error("Thiếu --tournament <id>");
  if (args.includes("--apply")) {
    const rows = Number(opt("rows"));
    const totalXp = Number(opt("xp"));
    const dating = opt("dating");
    if (!rows || !totalXp || (dating !== "original" && dating !== "now")) {
      throw new Error("--apply cần --rows, --xp và --dating original|now");
    }
    const r = await applyTeamMissionXpBackfill({ tournamentId, expected: { rows, totalXp }, dating });
    console.log(`Đã cộng bù ${r.awarded} dòng, ${r.totalXp} XP.`);
    return;
  }
  const plan = await planTeamMissionXpBackfill(tournamentId);
  const teams = new Map<string, { users: Set<string>; xp: number }>();
  for (const r of plan) {
    const t = teams.get(r.team) ?? { users: new Set<string>(), xp: 0 };
    t.users.add(r.userId);
    t.xp += r.amount;
    teams.set(r.team, t);
  }
  for (const [name, t] of teams) console.log(`${name}: ${t.users.size} người, ${t.xp} XP`);
  const total = plan.reduce((s, r) => s + r.amount, 0);
  const users = new Set(plan.map((r) => r.userId)).size;
  console.log(`Tổng: ${teams.size} đội, ${users} người, ${plan.length} dòng, ${total} XP. Chưa ghi gì.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
