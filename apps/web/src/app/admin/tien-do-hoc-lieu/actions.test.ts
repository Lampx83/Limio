import { beforeEach, describe, expect, it, vi } from "vitest";

const setTicked = vi.fn();
const setCourseRunning = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@feedbackme/core-lms", () => ({ isAdmin: async () => true }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/activeCourse", () => ({ setTicked, setCourseRunning }));
vi.mock("@feedbackme/db", () => ({ prisma: { course: { findUnique: async ({ where }: { where: { slug: string } }) => (where.slug === "toan-9" ? { id: "c9" } : null) } } }));
vi.mock("./loadMaterials", async () => ({ loadProfiles: async () => (await import("@/lib/courseProfiles")).DEFAULT_PROFILES }));

const { tickItem, setCourseRunningAction } = await import("./actions");
const form = (khoa: string) => {
  const f = new FormData();
  f.set("khoa", khoa);
  f.set("on", "1");
  return f;
};

describe("bật máy và tích món cho khoá chưa khai giáo trình", () => {
  beforeEach(() => vi.clearAllMocks());

  it("tên một khoá có thật thì tích và bật được", async () => {
    await tickItem("toan-9", "pictures", true);
    expect(setTicked).toHaveBeenCalledWith("toan-9", "pictures", true);
    await setCourseRunningAction(form("toan-9"));
    expect(setCourseRunning.mock.calls[0]![3]).toContain("toan-9");
  });

  it("mã không phải giáo trình, cũng không phải khoá thì không tích được", async () => {
    await expect(tickItem("khong-co", "pictures", true)).rejects.toThrow();
    expect(setTicked).not.toHaveBeenCalled();
  });
});
