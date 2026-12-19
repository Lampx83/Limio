import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ hashes: new Map<string, Record<string, string>>(), lockUntil: 0, published: [] as any[] }));

vi.mock("@feedbackme/db", () => ({ prisma: { gameTeam: { findMany: vi.fn(async () => []) } } }));
vi.mock("../realtime/publisher", () => ({ publish: vi.fn(async (_c: string, ev: unknown) => void h.published.push(ev)) }));
vi.mock("../redis", () => ({
  getRedis: () => ({
    set: async (_k: string, _v: string, _px: string, ms: number) => {
      if (Date.now() < h.lockUntil) return null;
      h.lockUntil = Date.now() + ms;
      return "OK";
    },
    smembers: async () => [...h.hashes.keys()],
    pipeline: () => {
      const ops: Array<() => unknown> = [];
      const row = (k: string) => h.hashes.get(k.split(":").pop()!)!;
      return {
        hincrby: (k: string, f: string, n: number) => ops.push(() => (row(k)[f] = String(Number(row(k)[f]) + n))),
        hset: (k: string, f: string, v: string) => ops.push(() => (row(k)[f] = v)),
        hgetall: (k: string) => ops.push(() => ({ ...row(k) })),
        exec: async () => ops.map((op) => [null, op()]),
      };
    },
  }),
}));

import { applyScore, LEADERBOARD_TICK_MS } from "./bus";

beforeEach(() => {
  vi.useFakeTimers();
  h.lockUntil = 0;
  h.published.length = 0;
  h.hashes.clear();
  for (let i = 0; i < 300; i++) h.hashes.set(`p${i}`, { displayName: `Người ${i}`, totalScore: "0", streak: "0" });
});
afterEach(() => vi.useRealTimers());

describe("applyScore — gộp cập nhật bảng điểm", () => {
  it("300 người trả lời trong một nhịp chỉ phát bảng điểm một lần, đủ điểm của tất cả", async () => {
    for (let i = 0; i < 300; i++) await applyScore("s1", `p${i}`, 100 + i, true);
    expect(h.published).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(LEADERBOARD_TICK_MS);
    expect(h.published).toHaveLength(1);
    expect(h.published[0].type).toBe("leaderboard.updated");
    expect(h.published[0].leaderboard).toHaveLength(300);
    expect(h.published[0].leaderboard[0]).toMatchObject({ participantId: "p299", totalScore: 399, streak: 1 });
    expect(h.published[0].leaderboard.every((p: { totalScore: number }) => p.totalScore >= 100)).toBe(true);
  });

  it("người trả lời ở nhịp sau vẫn được phát, không bị nuốt", async () => {
    await applyScore("s1", "p0", 100, true);
    await vi.advanceTimersByTimeAsync(LEADERBOARD_TICK_MS);
    await applyScore("s1", "p1", 500, true);
    await vi.advanceTimersByTimeAsync(LEADERBOARD_TICK_MS);
    expect(h.published).toHaveLength(2);
    expect(h.published[1].leaderboard[0]).toMatchObject({ participantId: "p1", totalScore: 500 });
  });
});
