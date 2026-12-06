import { beforeEach, describe, expect, it, vi } from "vitest";

const disableReviewReminderByToken = vi.fn();
vi.mock("@feedbackme/core-feedback", () => ({ disableReviewReminderByToken }));

const post = async (fields: Record<string, string>) => {
  const { POST } = await import("./route");
  return POST(new Request("http://0.0.0.0:3000/api/unsubscribe/review", { method: "POST", body: new URLSearchParams(fields) }));
};

describe("POST /api/unsubscribe/review", () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = "auth";
    disableReviewReminderByToken.mockReset().mockResolvedValue(true);
  });

  it("mã đúng → tắt rồi quay lại trang, dùng địa chỉ tương đối (sau reverse proxy)", async () => {
    const res = await post({ e: "id", t: "ma" });
    expect(disableReviewReminderByToken).toHaveBeenCalledWith("id", "ma", "auth");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/unsubscribe/review?e=id&t=ma");
  });

  it("mã sai → 403", async () => {
    disableReviewReminderByToken.mockResolvedValue(false);
    expect((await post({ e: "id", t: "sai" })).status).toBe(403);
  });
});
