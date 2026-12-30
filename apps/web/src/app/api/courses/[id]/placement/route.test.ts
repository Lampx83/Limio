import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ user: vi.fn(), save: vi.fn(), remove: vi.fn(), retake: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId: m.user }));
vi.mock("@feedbackme/core-lms", async (orig) => ({ ...(await orig<typeof import("@feedbackme/core-lms")>()), savePlacement: m.save, removePlacement: m.remove, grantPlacementRetake: m.retake }));
import { CourseAuthzError, PlacementError } from "@feedbackme/core-lms";
import { DELETE, POST, PUT } from "./route";

const props = { params: Promise.resolve({ id: "c1" }) };
const req = (body: unknown) => new Request("http://x/api", { method: "POST", body: JSON.stringify(body) });
const LEARNER = "11111111-1111-4111-8111-111111111111";

describe("/api/courses/[id]/placement", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.user.mockResolvedValue("u1");
  });
  it("chưa đăng nhập: 401, không ghi gì", async () => {
    m.user.mockResolvedValue(null);
    for (const r of [await PUT(req({}), props), await DELETE(req({}), props), await POST(req({ userId: LEARNER }), props)]) expect(r.status).toBe(401);
    expect(m.save).not.toHaveBeenCalled();
    expect(m.remove).not.toHaveBeenCalled();
    expect(m.retake).not.toHaveBeenCalled();
  });
  it("chuyển lỗi thành mã đúng", async () => {
    m.save.mockRejectedValueOnce(new PlacementError("not_increasing"));
    const bad = await PUT(req({}), props);
    expect([bad.status, await bad.json()]).toEqual([400, { error: "not_increasing" }]);
    m.save.mockRejectedValueOnce(new CourseAuthzError("forbidden"));
    expect((await PUT(req({}), props)).status).toBe(403);
    m.retake.mockRejectedValueOnce(new PlacementError("nothing_to_retake"));
    expect((await POST(req({ userId: LEARNER }), props)).status).toBe(409);
    expect((await POST(req({ userId: "x" }), props)).status).toBe(400);
  });
  it("cho làm lại đúng người", async () => {
    expect((await POST(req({ userId: LEARNER }), props)).status).toBe(200);
    expect(m.retake).toHaveBeenCalledWith("u1", "c1", LEARNER);
  });
});
