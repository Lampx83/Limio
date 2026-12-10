import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ auth: vi.fn(), isAdmin: vi.fn(), get: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: m.auth }));
vi.mock("@feedbackme/core-lms", () => ({ isAdmin: m.isAdmin }));
vi.mock("@/lib/redis", () => ({ getRedis: () => ({ get: m.get }) }));

const call = async (query = "?id=english-idioms") =>
  (await import("./route")).GET(new Request(`http://x/api/admin/content-progress${query}`));

describe("trạng thái máy làm học liệu", () => {
  beforeEach(() => {
    m.auth.mockReset().mockResolvedValue({ user: { id: "u1" } });
    m.isAdmin.mockReset().mockResolvedValue(true);
    m.get.mockReset().mockResolvedValue(JSON.stringify({ updatedAt: "2026-12-10T02:00:00Z", workers: [{ name: "idiom-film" }], groups: [1] }));
  });

  it("không phải quản trị thì không xem được", async () => {
    m.isAdmin.mockResolvedValue(false);
    expect((await call()).status).toBe(403);
    expect(m.get).not.toHaveBeenCalled();
  });

  it("chỉ trả giờ cập nhật và danh sách máy, không trả cả bảng", async () => {
    const res = await call();
    expect(await res.json()).toEqual({ updatedAt: "2026-12-10T02:00:00Z", workers: [{ name: "idiom-film" }] });
    expect(m.get).toHaveBeenCalledWith("ops:content-progress:english-idioms");
  });

  it("mã dự án lạ thì từ chối, chưa có dữ liệu thì 404", async () => {
    expect((await call("?id=../x")).status).toBe(400);
    m.get.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });
});
