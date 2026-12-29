import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ assertEdit: vi.fn(), invite: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUserId: async () => "u1" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@feedbackme/db", async () => {
  const actual = await vi.importActual<typeof import("@feedbackme/db")>("@feedbackme/db");
  return { ...actual, prisma: { courseSection: { findUnique: async () => ({ course: { organizationId: null } }) } } };
});
vi.mock("@feedbackme/core-lms", async () => {
  const actual = await vi.importActual<typeof import("@feedbackme/core-lms")>("@feedbackme/core-lms");
  return { ...actual, assertCanEditCohort: m.assertEdit, findOrInviteUserByEmail: m.invite, updateCohort: m.update };
});

import { CourseAuthzError } from "@feedbackme/core-lms";
import { PATCH } from "./route";

const call = (body: unknown) =>
  PATCH(new Request("http://localhost:3000/api/cohorts/c1", { method: "PATCH", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: "c1" }),
  });

beforeEach(() => {
  m.assertEdit.mockReset().mockResolvedValue({ id: "c1", courseId: "k1" });
  m.invite.mockReset().mockResolvedValue({ userId: "gv", invited: true });
  m.update.mockReset().mockResolvedValue(undefined);
});

describe("PATCH /api/cohorts/[id]", () => {
  it("không có quyền sửa lớp thì 403 và không mời ai", async () => {
    m.assertEdit.mockRejectedValue(new CourseAuthzError("forbidden"));
    const res = await call({ instructorEmail: "ai-do@example.com" });
    expect(res.status).toBe(403);
    expect(m.invite).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("có quyền thì mời và gán giảng viên như cũ", async () => {
    const res = await call({ instructorEmail: "gv@example.com" });
    expect(await res.json()).toEqual({ ok: true, invited: true });
    expect(m.update).toHaveBeenCalledWith("u1", "c1", expect.objectContaining({ instructorId: "gv" }));
  });
});
