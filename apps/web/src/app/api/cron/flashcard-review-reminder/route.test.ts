import { beforeEach, describe, expect, it, vi } from "vitest";

const sendDueReviewReminders = vi.fn();
const sendTemplatedEmail = vi.fn();
vi.mock("@feedbackme/core-feedback", () => ({ sendDueReviewReminders, reviewReminderToken: () => "ma" }));
vi.mock("@feedbackme/core-lms", () => ({ sendTemplatedEmail }));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://limio.vn" }));

const get = async (authorization?: string) => {
  const { GET } = await import("./route");
  return GET(new Request("http://x/api/cron/flashcard-review-reminder", { headers: authorization ? { authorization } : {} }));
};

describe("GET /api/cron/flashcard-review-reminder", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "cron";
    process.env.NEXTAUTH_SECRET = "auth";
    sendTemplatedEmail.mockReset().mockResolvedValue({ delivered: true, loggedOnly: false });
    sendDueReviewReminders.mockReset().mockImplementation(async (send) => {
      const ok = await send({ enrollmentId: "e", email: "a@e.com", courseSlug: "s", courseLanguage: "en", organizationId: null });
      return { sent: ok ? 1 : 0, failed: ok ? 0 : 1 };
    });
  });

  it("thiếu hay sai khoá cron → 401, không gửi gì; máy chủ chưa đặt khoá cũng vậy", async () => {
    expect((await get()).status).toBe(401);
    expect((await get("Bearer sai")).status).toBe(401);
    delete process.env.CRON_SECRET;
    expect((await get("Bearer undefined")).status).toBe(401);
    expect(sendDueReviewReminders).not.toHaveBeenCalled();
  });

  it("gửi bằng mẫu thư nhắc ôn và báo số thư", async () => {
    const res = await get("Bearer cron");
    expect(await res.json()).toEqual({ ok: true, sent: 1, failed: 0 });
    expect(sendTemplatedEmail.mock.calls[0]![0]).toMatchObject({ key: "flashcard.review_due_en", to: "a@e.com" });
  });

  it("nhà cung cấp thư báo lỗi → tính là chưa gửi", async () => {
    sendTemplatedEmail.mockResolvedValue({ delivered: false, loggedOnly: false });
    expect(await (await get("Bearer cron")).json()).toEqual({ ok: true, sent: 0, failed: 1 });
  });
});
