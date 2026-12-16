import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  courses: vi.fn(),
  ticked: vi.fn(),
  courseFind: vi.fn(),
  jobFind: vi.fn(),
  jobUpdateMany: vi.fn(),
  jobUnique: vi.fn(),
  lessonFind: vi.fn(),
}));
vi.mock("@/lib/activeCourse", () => ({ getActiveCourses: h.courses, getTicked: h.ticked }));
vi.mock("@feedbackme/db", () => ({
  prisma: {
    course: { findUnique: h.courseFind },
    productionJob: { findMany: h.jobFind, updateMany: h.jobUpdateMany, findUniqueOrThrow: h.jobUnique },
    lesson: { findUnique: h.lessonFind },
  },
}));

import { claimJob } from "./jobs";

const WHOLE = "course";
const job = (id: string, courseId: string) => ({ id, courseId, item: "pictures", target: WHOLE, status: "queued", notBefore: new Date(0), createdAt: new Date(1), dependsOn: [] });

describe("máy nhận việc khi nhiều giáo trình cùng chạy", () => {
  beforeEach(() => {
    Object.values(h).forEach((f) => f.mockReset());
    h.ticked.mockResolvedValue(["pictures"]);
    h.courseFind.mockImplementation(async ({ where }: { where: { slug: string } }) => ({ id: `id-${where.slug}`, slug: where.slug, title: where.slug, production: { brief: "" } }));
    h.jobUpdateMany.mockResolvedValue({ count: 1 });
    h.jobUnique.mockResolvedValue({ note: null });
  });

  it("khoá đầu hết việc thì lấy việc của khoá kế, không bị chặn", async () => {
    h.courses.mockResolvedValue(["a", "b"]);
    h.jobFind.mockImplementation(async ({ where }: { where: { courseId: string } }) => (where.courseId === "id-b" ? [job("j1", "id-b")] : []));
    const got = await claimJob("w", ["pictures"]);
    expect(got?.id).toBe("j1");
    expect(got?.course.slug).toBe("b");
  });

  it("cả hai còn việc thì khoá bấm Chạy trước được giao trước", async () => {
    h.courses.mockResolvedValue(["a", "b"]);
    h.jobFind.mockImplementation(async ({ where }: { where: { courseId: string } }) => [job(`job-${where.courseId}`, where.courseId)]);
    expect((await claimJob("w", ["pictures"]))?.course.slug).toBe("a");
  });

  it("không khoá nào chạy thì không giao gì", async () => {
    h.courses.mockResolvedValue([]);
    expect(await claimJob("w", ["pictures"])).toBeNull();
    expect(h.jobUpdateMany).not.toHaveBeenCalled();
  });

  it("khoá chạy mà chưa tích món máy này làm được thì bỏ qua, xét khoá kế", async () => {
    h.courses.mockResolvedValue(["a", "b"]);
    h.ticked.mockImplementation(async (slug: string) => (slug === "a" ? [] : ["pictures"]));
    h.jobFind.mockImplementation(async ({ where }: { where: { courseId: string } }) => [job(`job-${where.courseId}`, where.courseId)]);
    expect((await claimJob("w", ["pictures"]))?.course.slug).toBe("b");
  });
});
