import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Học viên đã rời một khoá, đang học một khoá, học xong một khoá.
const { rows } = vi.hoisted(() => {
  const row = (slug: string, title: string, status: string) => ({
    id: `e-${slug}`,
    courseId: slug,
    status,
    lastLessonId: `${slug}-b1`,
    enrolledAt: new Date("2026-12-01"),
    course: { id: slug, slug, title },
  });
  return {
    rows: [
      row("roi", "Khoá đã rời", "dropped"),
      row("dang", "Khoá đang học", "active"),
      row("xong", "Khoá học xong", "completed"),
      row("hoan", "Khoá đã hoàn tiền", "refunded"),
    ],
  };
});

vi.mock("@feedbackme/db", async (original) => ({
  ...(await original<object>()),
  prisma: {
    enrollment: {
      // Lọc theo status như Postgres, để test bám vào kết quả chứ không vào cách gọi.
      findMany: async ({ where }: { where: { status?: { in?: string[] } } }) =>
        rows.filter((r) => !where.status?.in || where.status.in.includes(r.status)),
    },
    user: { findUniqueOrThrow: async () => ({ helpTourCompletedByRole: { learner: "2026-12-01" } }) },
    userCourseProgress: { findMany: async () => [] },
    userBadge: { findMany: async () => [] },
    learningEvent: { findMany: async () => [] },
    tournament: { count: async () => 0 },
  },
}));
vi.mock("@feedbackme/core-lms", async () => ({
  listEnrollmentsForUser: (await vi.importActual<typeof import("@feedbackme/core-lms")>("@feedbackme/core-lms")).listEnrollmentsForUser,
  hasStartedCourse: () => true,
  getLearnerSampleCourse: async () => null,
  getCourseProgress: async (_u: string, courseId: string) => ({
    totalLessons: 10,
    completedLessons: 1,
    courseCompletionPct: 10,
    modules: [{ lessons: [{ id: `${courseId}-b1`, title: "Bài 1", completed: false }] }],
  }),
}));
vi.mock("@feedbackme/core-feedback", () => ({ getLearnerSkillStates: async () => [] }));
vi.mock("@feedbackme/core-gamification", () => ({ getLeaderboard: async () => ({ entries: [], top: [], viewer: null }) }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", name: "An", roles: ["learner"] } }) }));
vi.mock("@/lib/active-role", () => ({ getActiveRole: async () => "learner" }));
vi.mock("@/lib/learnerTodo", () => ({ loadLearnerTodo: async () => [] }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/components/HelpTour", () => ({ default: () => null }));
vi.mock("@/components/calendar/CalendarLoader", () => ({ default: () => null }));
vi.mock("@/components/MyAttendanceCard", () => ({ default: () => null }));
vi.mock("@/components/todo/LearnerTodoPanel", () => ({ default: () => null }));

import LearnerDashboard from "./page";

describe("Bảng học của tôi", () => {
  it("không hiện, không đếm khoá học viên đã rời; nút học tiếp cũng không trỏ về khoá đó", async () => {
    const html = renderToStaticMarkup(await LearnerDashboard({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Khoá đang học");
    expect(html).toContain("Khoá học xong");
    expect(html).not.toContain("Khoá đã rời");
    expect(html).not.toContain("Khoá đã hoàn tiền");
    expect(html).not.toContain("/learn/roi");
    expect(html).toContain("2/20");
  });
});
