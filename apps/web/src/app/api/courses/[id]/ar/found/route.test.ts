import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArError } from "@feedbackme/core-feedback";

const m = vi.hoisted(() => ({ requireUserId: vi.fn(), recordArFind: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId: m.requireUserId }));
vi.mock("@feedbackme/core-feedback", async (original) => ({
  ...(await original<typeof import("@feedbackme/core-feedback")>()),
  recordArFind: m.recordArFind,
}));

const post = async (body: unknown) => (await import("./route")).POST(new Request("http://x/api/courses/c1/ar/found", { method: "POST", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "c1" }) });

describe("POST /api/courses/[id]/ar/found", () => {
  beforeEach(() => {
    m.requireUserId.mockReset().mockResolvedValue("me");
    m.recordArFind.mockReset().mockResolvedValue(undefined);
  });

  it("chưa đăng nhập → 401", async () => {
    m.requireUserId.mockResolvedValue(null);
    expect((await post({})).status).toBe(401);
    expect(m.recordArFind).not.toHaveBeenCalled();
  }, 30_000);

  it("ghi cho chính người đăng nhập, bỏ trường lạ", async () => {
    expect((await post({ lessonId: "l", itemId: "i", film: true, userId: "ke-khac" })).status).toBe(200);
    expect(m.recordArFind).toHaveBeenCalledWith("me", "c1", { lessonId: "l", itemId: "i", film: true });
  });

  it.each([["validation_failed", 400], ["not_enrolled", 403], ["not_found", 404]] as const)("lỗi %s → %i", async (code, status) => {
    m.recordArFind.mockRejectedValue(new ArError(code));
    expect((await post({})).status).toBe(status);
  });
});
