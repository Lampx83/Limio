// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CourseAttendancePage from "./page";

const canGradeCourse = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn(), useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@feedbackme/core-lms", () => ({
  AttendanceError: class extends Error {},
  CourseAuthzError: class extends Error {},
  canGradeCourse: (...args: unknown[]) => canGradeCourse(...args),
  getCourseAttendanceOverview: async () => ({
    courseId: "c1",
    courseTitle: "UI/UX",
    sections: [],
    selected: null,
    meetings: [],
    meetingCount: 0,
    rows: [],
  }),
}));

async function backLink() {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(await CourseAttendancePage({ params: Promise.resolve({ id: "c1" }) }));
  return host.querySelector("a")!.getAttribute("href");
}

describe("trang tổng hợp điểm danh: liên kết quay lại", () => {
  beforeEach(() => canGradeCourse.mockReset());

  it("người có tên trong khoá quay về tab Lớp học của khoá", async () => {
    canGradeCourse.mockResolvedValue(true);
    expect(await backLink()).toBe("/instructor/courses/c1?tab=sections");
    expect(canGradeCourse).toHaveBeenCalledWith("u1", "c1");
  });

  it("quản trị trường không vào được trang khoá nên quay về trang Lớp và giáo viên", async () => {
    canGradeCourse.mockResolvedValue(false);
    expect(await backLink()).toBe("/org-admin/lop-hoc?khoa=c1");
  });
});
