import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const enterQr = vi.fn();
const allow = vi.fn(async (_scope: string, _subject: string, _limit: number, _windowMs: number) => ({ ok: true as const, remaining: 1 }));
const requireUserId = vi.fn(async (): Promise<string | null> => null);

vi.mock("next/headers", () => ({ cookies: () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined) }) }));
vi.mock("@/lib/session", () => ({ requireUserId }));
vi.mock("@/lib/rate-limit", () => ({ allow }));
vi.mock("@feedbackme/core-lms", async (original) => ({ ...(await original<typeof import("@feedbackme/core-lms")>()), enterQr }));

const scan = async (query = "s=abc&t=7&k=sig") => {
  const { GET } = await import("./route");
  // Sau reverse proxy, địa chỉ request là địa chỉ nội bộ: chuyển hướng không được dựa vào nó.
  return GET(new Request(`http://web:3000/api/qr-attendance/enter?${query}`, { headers: { "x-forwarded-for": "203.0.113.9" } }));
};

describe("GET /api/qr-attendance/enter", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_BASE_PATH = "/limio";
    jar.clear();
    enterQr.mockReset().mockResolvedValue({ kind: "ticket", ticket: "7.99.x" });
    allow.mockClear();
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_BASE_PATH;
  });

  it("đặt cookie máy và vé rồi chuyển tới trang điểm danh, giữ tiền tố", async () => {
    const res = await scan();
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/limio/diem-danh/abc");
    const cookies = res.headers.getSetCookie();
    const device = cookies.find((c) => c.startsWith("fbm_qr_device="))!;
    const ticket = cookies.find((c) => c.startsWith("fbm_qrt_abc="))!;
    expect(device).toMatch(/HttpOnly/i);
    expect(device).toMatch(/SameSite=lax/i);
    expect(device).toContain(`Max-Age=${400 * 24 * 3600}`);
    expect(ticket).toContain("fbm_qrt_abc=7.99.x");
    expect(ticket).toContain("Max-Age=180");
    expect(ticket).toMatch(/HttpOnly/i);
    expect(enterQr).toHaveBeenCalledWith(expect.objectContaining({ sessionId: "abc", slot: 7, sig: "sig", userId: null }));
  });

  it("giữ nguyên mã máy đã có", async () => {
    jar.set("fbm_qr_device", "may-cu");
    const res = await scan();
    expect(res.headers.getSetCookie().find((c) => c.startsWith("fbm_qr_device="))).toContain("fbm_qr_device=may-cu");
  });

  it("Review 5: 60 máy sau cùng một IP, mỗi máy một khoá giới hạn riêng", async () => {
    for (let i = 0; i < 60; i++) {
      jar.set("fbm_qr_device", `may-${i}`);
      expect((await scan()).headers.get("location")).toBe("/limio/diem-danh/abc");
    }
    const subjects = allow.mock.calls.map((c) => c[1]);
    expect(new Set(subjects).size).toBe(60);
    expect(subjects.join()).not.toContain("203.0.113.9");
  });

  it("mã hỏng thì chuyển tới trang kèm mã lỗi, không đặt vé", async () => {
    const { QrAttendanceError } = await import("@feedbackme/core-lms");
    enterQr.mockRejectedValue(new QrAttendanceError("code_expired"));
    const res = await scan();
    expect(res.headers.get("location")).toBe("/limio/diem-danh/abc?loi=code_expired");
    expect(res.headers.getSetCookie().some((c) => c.startsWith("fbm_qrt_"))).toBe(false);
  });

  it("quá giới hạn thì không gọi lõi", async () => {
    allow.mockResolvedValueOnce({ ok: false, retryAfterSec: 5 } as never);
    const res = await scan();
    expect(res.headers.get("location")).toBe("/limio/diem-danh/abc?loi=thu_lai");
    expect(enterQr).not.toHaveBeenCalled();
  });

  it("thiếu tham số phiên thì trả 400", async () => {
    expect((await scan("t=1&k=b")).status).toBe(400);
  });
});
