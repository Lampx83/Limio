import { beforeEach, describe, expect, it, vi } from "vitest";
import { PalaceError } from "@feedbackme/core-feedback";

const m = vi.hoisted(() => ({ requireUserId: vi.fn(), recordPalaceRecall: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId: m.requireUserId }));
vi.mock("@feedbackme/core-feedback", async (original) => ({
  ...(await original<typeof import("@feedbackme/core-feedback")>()),
  recordPalaceRecall: m.recordPalaceRecall,
}));

const post = async (body: unknown) => (await import("./route")).POST(new Request("http://x/api/courses/c1/palace/recall", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "c1" }) });

describe("POST /api/courses/[id]/palace/recall", () => {
  beforeEach(() => {
    m.requireUserId.mockReset().mockResolvedValue("me");
    m.recordPalaceRecall.mockReset().mockResolvedValue(undefined);
  });

  it("chưa đăng nhập → 401", async () => {
    m.requireUserId.mockResolvedValue(null);
    expect((await post({})).status).toBe(401);
    expect(m.recordPalaceRecall).not.toHaveBeenCalled();
  });

  it("ghi cho chính người đăng nhập, bỏ trường lạ", async () => {
    const res = await post({ itemId: "i", remembered: true, recallId: "r", userId: "ke-khac" });
    expect(res.status).toBe(200);
    expect(m.recordPalaceRecall).toHaveBeenCalledWith("me", "c1", { itemId: "i", remembered: true, recallId: "r" });
  });

  it.each([["validation_failed", 400], ["not_enrolled", 403], ["not_in_palace", 404]] as const)("lỗi %s → %i", async (code, status) => {
    m.recordPalaceRecall.mockRejectedValue(new PalaceError(code));
    expect((await post({})).status).toBe(status);
  }, 30_000);
});
