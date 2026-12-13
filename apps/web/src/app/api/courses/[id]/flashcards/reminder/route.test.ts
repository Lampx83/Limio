import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUserId = vi.fn();
const setReviewReminder = vi.fn();
vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@feedbackme/core-feedback", () => ({ setReviewReminder }));

const ME = "11111111-2222-4333-8444-555555555555";
const post = async (raw: string) => {
  const { POST } = await import("./route");
  return POST(new Request("http://x/api/courses/c/flashcards/reminder", { method: "POST", body: raw }), { params: Promise.resolve({ id: "c" }) });
};

describe("POST /api/courses/[id]/flashcards/reminder", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue(ME);
    setReviewReminder.mockReset().mockResolvedValue(undefined);
  });

  it("chưa đăng nhập → 401", async () => {
    requireUserId.mockResolvedValue(null);
    expect((await post('{"enabled":true}')).status).toBe(401);
    expect(setReviewReminder).not.toHaveBeenCalled();
  });

  it("bật cho CHÍNH người đăng nhập", async () => {
    const res = await post('{"enabled":true,"userId":"khac"}');
    expect(await res.json()).toEqual({ enabled: true });
    expect(setReviewReminder).toHaveBeenCalledWith(ME, "c", true);
  });

  it("enabled không phải đúng/sai → 400", async () => {
    expect((await post('{"enabled":"yes"}')).status).toBe(400);
    expect((await post("hỏng")).status).toBe(400);
    expect(setReviewReminder).not.toHaveBeenCalled();
  });

  it("chưa ghi danh → 403", async () => {
    setReviewReminder.mockRejectedValue(Object.assign(new Error(), { name: "FlashcardError", code: "not_enrolled" }));
    expect((await post('{"enabled":true}')).status).toBe(403);
  });
});
