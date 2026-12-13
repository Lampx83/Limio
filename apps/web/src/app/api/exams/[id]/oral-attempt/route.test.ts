import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Học viên bắt đầu lượt vấn đáp khi quỹ lượt của giảng viên đã hết: chỉ trả mã
 * lỗi, không lộ tên gói / tên tổ chức / số đã dùng (docs/tieu-chi/goi-tai-khoan.md).
 */

const requireUserId = vi.fn();
const startOralExamAttempt = vi.fn();

class PlanLimitError extends Error {
  readonly code = "plan_limit_reached" as const;
  constructor(readonly details: Record<string, unknown>) {
    super("plan_limit_reached");
  }
}

vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@feedbackme/core-lms", () => ({ PlanLimitError, startOralExamAttempt }));
vi.mock("@feedbackme/db", () => ({ prisma: {} }));
vi.mock("@/lib/exam-live-bus", () => ({ upsertOnStart: vi.fn() }));
vi.mock("@/lib/apiHelpers", () => ({ mapKnownError: () => null }));

describe("POST /api/exams/[id]/oral-attempt", () => {
  beforeEach(() => {
    requireUserId.mockReset().mockResolvedValue("sv-1");
    startOralExamAttempt.mockReset();
  });

  it("hết lượt vấn đáp của gói ⇒ 409 plan_limit_reached, không có details", async () => {
    startOralExamAttempt.mockRejectedValue(
      new PlanLimitError({
        key: "ai_oral.monthly_attempts",
        limit: 2,
        used: 2,
        source: "organization",
        planKey: "org_khoa",
        organizationName: "Khoa Toán",
        allowed: false,
      }),
    );
    const { POST } = await import("./route");
    const res = await POST(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: "e1" }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body).toEqual({ error: "plan_limit_reached" });
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("org_khoa");
    expect(raw).not.toContain("Khoa Toán");
  });
});
