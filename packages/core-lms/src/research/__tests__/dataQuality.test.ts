import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { buildDataQualityReport } from "../dataQuality";
import { classifyTraffic, isExamEventType } from "../traffic";

const NOW = new Date("2026-12-29T05:00:00Z"); // 12 giờ trưa giờ Việt Nam
const ago = (days: number, hours = 0) => new Date(NOW.getTime() - (days * 24 + hours) * 3_600_000);

async function user(email: string, createdAt = ago(10), roles: string[] = ["learner"]) {
  const u = await prisma.user.create({ data: { email, displayName: "X", createdAt } });
  for (const name of roles) {
    const role = await prisma.role.upsert({ where: { name }, update: {}, create: { name } });
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
  }
  return u.id;
}
const event = (userId: string | null, eventType: string, occurredAt: Date, payload: object = {}) =>
  prisma.learningEvent.create({ data: { userId, eventType, occurredAt, payload } });

describe("phân loại người và sự kiện", () => {
  it("isExamEventType: bài thi tính, luyện tập không tính", () => {
    expect(isExamEventType("exam.attempt.started")).toBe(true);
    expect(isExamEventType("exam.practice.answered")).toBe(false);
    expect(isExamEventType("quiz.submitted")).toBe(false);
  });

  it("classifyTraffic: thử > tải > nhân sự > thật; email khoá 65 không bị coi là thử tải", () => {
    expect(classifyTraffic({ email: "a@truong.test", staff: true })).toBe("test");
    expect(classifyTraffic({ email: "x@feedbackme.dev", staff: false })).toBe("test");
    expect(classifyTraffic({ email: "loadtest-12@limio.vn", staff: false })).toBe("load");
    expect(classifyTraffic({ email: "gv@neu.edu.vn", staff: true })).toBe("staff");
    expect(classifyTraffic({ email: "11230001-k65@st.neu.edu.vn", staff: false })).toBe("real");
  });
});

describe("buildDataQualityReport", () => {
  it("phân loại trong SQL khớp với hàm TypeScript", async () => {
    await event(await user("a@truong.test"), "lesson.viewed", ago(0, 1));
    await event(await user("loadtest-1@limio.vn"), "lesson.viewed", ago(0, 1));
    await event(await user("gv@e.com", ago(10), ["instructor"]), "exam.published", ago(0, 1));
    await event(await user("sv-k65@e.com"), "exam.attempt.started", ago(0, 1));
    const r = await buildDataQualityReport(NOW);
    expect(r.learningEvents.byTraffic).toEqual({ real: 1, test: 1, staff: 1, load: 1 });
    expect(r.learningEvents).toMatchObject({ total: 4, exam: 2, withoutUser: 0, duplicates: 0 });
    expect(r.learningEvents.byType).toContainEqual({ type: "lesson.viewed", count: 2, latestAt: ago(0, 1).toISOString() });
  });

  it("đếm bản ghi trùng và loại sự kiện bỗng về 0", async () => {
    const u = await user("s@e.com");
    const at = ago(0, 2);
    await event(u, "lesson.viewed", at, { lessonId: "1" });
    await event(u, "lesson.viewed", at, { lessonId: "1" });
    for (let d = 1; d <= 7; d++) for (let i = 0; i < 5; i++) await event(u, "quiz.submitted", new Date(ago(d, 1).getTime() + i));
    const r = await buildDataQualityReport(NOW);
    expect(r.learningEvents.duplicates).toBe(1);
    expect(r.learningEvents.silentTypes).toEqual([{ type: "quiz.submitted", previousDailyAverage: 5 }]);
  });

  it("lượt gọi AI: tỉ lệ thiếu mô hình, thiếu người, lỗi, dự phòng theo tính năng", async () => {
    const userId = await user("s2@e.com");
    const row = { occurredAt: ago(0, 1), userId, feature: "oral_exam.turn", kind: "chat", provider: "self_hosted", modelRequested: "m", modelServed: "m", latencyMs: 100, status: "ok" };
    await prisma.aiCallLog.createMany({
      data: [row, { ...row, latencyMs: 300 }, { ...row, modelServed: null, userId: null, fallback: true }, { ...row, modelServed: null, status: "error", errorCode: "http_503" }],
    });
    // Đọc thành tiếng và chuyển chữ không trả tên mô hình; không phải dữ liệu thiếu.
    await prisma.aiCallLog.create({ data: { ...row, feature: "practice.voice", kind: "tts", modelRequested: null, modelServed: null } });
    const r = await buildDataQualityReport(NOW);
    expect(r.aiCalls).toMatchObject({ total: 5, missingUser: 1, missingModelRequested: 0, okWithoutModelServed: 1, errors: 1, fallbacks: 1 });
    expect(r.aiCalls.byFeature).toEqual([
      { feature: "oral_exam.turn", kind: "chat", count: 4, errors: 1, medianLatencyMs: 100 },
      { feature: "practice.voice", kind: "tts", count: 1, errors: 0, medianLatencyMs: 100 },
    ]);
    expect(r.aiCalls.byError).toEqual([{ errorCode: "http_503", count: 1 }]);
  });

  it("phễu: đo trong 7 ngày đầu, tách người chỉ vào thi, bỏ tài khoản thử và nhân sự", async () => {
    // Đăng ký lúc 11 giờ đêm giờ Việt Nam: hoạt động 2 giờ sau đã là "ngày sau" theo lịch Việt Nam.
    const signup = new Date("2026-12-15T16:00:00Z");
    const after = (h: number) => new Date(signup.getTime() + h * 3_600_000);
    const active = await user("p1@e.com", signup);
    await event(active, "lesson.viewed", after(0.5));
    await event(active, "quiz.submitted", after(2));
    const once = await user("p2@e.com", signup);
    await event(once, "lesson.viewed", after(0.5));
    await event(once, "lesson.viewed", after(24 * 9)); // sau 7 ngày: không tính
    const exam = await user("p3@e.com", signup);
    await event(exam, "exam.attempt.started", after(1));
    await user("p4@e.com", signup);
    await user("p5@truong.test", signup);
    await user("p6@e.com", signup, ["instructor"]);
    await user("p7@e.com", ago(2)); // chưa đủ 7 ngày để theo dõi
    const course = await prisma.course.create({ data: { title: "K", slug: "dq-k", description: "x", status: "published" } });
    const section = await prisma.courseSection.create({ data: { courseId: course.id, code: "A", name: "A" } });
    await prisma.enrollment.create({ data: { userId: active, courseId: course.id, sectionId: section.id, courseVersion: 1, enrolledAt: after(0.2) } });
    const { funnel } = await buildDataQualityReport(NOW);
    expect(funnel.all).toEqual({ signedUp: 4, enrolled: 1, firstActivity: 2, returnedLaterDay: 1 });
    expect(funnel.examOnly).toEqual({ signedUp: 1, enrolled: 0, firstActivity: 0, returnedLaterDay: 0 });
    expect(funnel.others).toEqual({ signedUp: 3, enrolled: 1, firstActivity: 2, returnedLaterDay: 1 });
  });

  it("báo cáo không mang danh tính nào", async () => {
    const id = await user("rieng-tu@e.com");
    await event(id, "lesson.viewed", ago(0, 1), { note: "bí mật" });
    expect(JSON.stringify(await buildDataQualityReport(NOW))).not.toMatch(new RegExp(`rieng-tu|bí mật|${id}`));
  });
});
