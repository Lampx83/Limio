import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PARTICIPANTS_PER_SESSION } from "@/lib/gameshow/constants";
import { POST } from "./route";

// Đếm như rateLimit thật (không cần Redis): vượt trần trong cùng một khoá thì chặn.
const hits = new Map<string, number>();
vi.mock("@/lib/realtime/rateLimit", () => ({
  rateLimit: async (key: string, limit: number) => {
    const n = (hits.get(key) ?? 0) + 1;
    hits.set(key, n);
    return { ok: n <= limit, remaining: Math.max(0, limit - n), resetMs: 0 };
  },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/gameshow/bus", () => ({ seedParticipant: async () => {} }));
vi.mock("@feedbackme/db", () => ({
  prisma: {
    gameSession: {
      findUnique: async () => ({ id: "s1", status: "lobby", teamModeEnabled: false, maxParticipants: null, _count: { participants: 0 } }),
    },
    gameParticipant: {
      create: async ({ data }: { data: { displayName: string } }) => ({ id: data.displayName, avatarKey: "fox", teamId: null, participantToken: "t", ...data }),
    },
  },
}));

const join = (code: string, name: string) =>
  POST(
    new Request("http://x/", { method: "POST", headers: { "x-forwarded-for": "203.0.113.5" }, body: JSON.stringify({ displayName: name }) }),
    { params: Promise.resolve({ code }) },
  );

describe("POST /api/gameshow/sessions/by-code/[code]/join", () => {
  beforeEach(() => hits.clear());

  it("cả phòng đầy người chung một mạng vào cùng phút vẫn được; quá sức chứa phòng mới bị chặn", async () => {
    for (let i = 0; i < MAX_PARTICIPANTS_PER_SESSION; i++) expect((await join("ABC123", `Người ${i}`)).status).toBe(200);
    expect((await join("ABC123", "Thừa")).status).toBe(429);
  });

  it("tính riêng từng phòng, không phân biệt hoa thường của mã", async () => {
    for (let i = 0; i < MAX_PARTICIPANTS_PER_SESSION; i++) await join("abc123", `Người ${i}`);
    expect((await join("ABC123", "Thừa")).status).toBe(429);
    expect((await join("XYZ789", "Phòng khác")).status).toBe(200);
  });
});
