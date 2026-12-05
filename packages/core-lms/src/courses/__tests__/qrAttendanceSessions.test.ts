/**
 * CENTER.C2-QR — mở và điều khiển phiên điểm danh QR (Q1–Q3, Q16, Q22 trong docs/superpowers/specs/2026-12-03-diem-danh-qr-design.md).
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { setClassSchedule } from "../classSchedule";
import { createCourse } from "../courses";
import { resolveDefaultSectionId } from "../../learning/enroll";
import { verifyQrCode } from "../qrAttendance/code";
import { extendQrIntake, getQrProjector, listQrBankQuestions, openQrSession, prepareQrSession, qrPhase } from "../qrAttendance/sessions";
import { MIN, QUICK, T0, addTeacher, later, makeUser, openOne, setupQr, type QrFixture } from "./qrFixture";

const SETUP_NOW = new Date("2026-11-30T03:00:00.000Z");
const PLAN = { startDate: "2026-12-07", totalMeetings: 2, slots: [{ weekday: 1, startTime: "08:00", durationMin: 120, room: "B2" }] };

const meetingsOf = (sectionId: string) => prisma.classMeeting.findMany({ where: { sectionId }, orderBy: { startsAt: "asc" } });

async function schedule(f: QrFixture) {
  await setClassSchedule(f.owner, f.sectionId, PLAN, prisma, SETUP_NOW);
  return meetingsOf(f.sectionId);
}

const open = (actor: string, sectionId: string, extra: Record<string, unknown> = {}, now: Date = T0) =>
  openQrSession(actor, { sectionId, quickQuestions: [QUICK], ...extra }, prisma, now);

describe("chọn buổi", () => {
  it("Q1: lớp chưa đặt lịch: người quản khoá mở được, tạo một buổi tự tạo 150 phút", async () => {
    const f = await setupQr("q1");
    const prep = await prepareQrSession(f.owner, f.sectionId, prisma, T0);
    expect(prep.choice).toEqual({ kind: "adhoc", scheduled: false });
    expect(prep.section).toMatchObject({ id: f.sectionId, label: "Lớp A", courseId: f.courseId, isDefault: false });
    expect(prep.runningSessionId).toBeNull();

    const { sessionId, meetingId } = await openOne(f);
    const m = await prisma.classMeeting.findUniqueOrThrow({ where: { id: meetingId } });
    expect([m.adhoc, m.seq, m.startsAt.getTime(), m.endsAt.getTime() - m.startsAt.getTime()]).toEqual([true, null, T0.getTime(), 150 * MIN]);
    expect((await prepareQrSession(f.owner, f.sectionId, prisma, later(MIN))).runningSessionId).toBe(sessionId);
    const s = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.intakeClosesAt.getTime()).toBe(T0.getTime() + 5 * MIN);
    expect(s.settings).toEqual({ perStudent: 1, durationSec: 30, intakeMin: 5, minCorrect: 0, requireRescan: false });
    expect(s.secret.length).toBeGreaterThanOrEqual(40);
  });

  it("độ dài buổi tự tạo sửa được trong giới hạn", async () => {
    const f = await setupQr("dur");
    await expect(open(f.owner, f.sectionId, { adhocDurationMin: 14 })).rejects.toMatchObject({ code: "validation_failed" });
    const { meetingId } = await open(f.owner, f.sectionId, { adhocDurationMin: 45 });
    const m = await prisma.classMeeting.findUniqueOrThrow({ where: { id: meetingId } });
    expect(m.endsAt.getTime() - m.startsAt.getTime()).toBe(45 * MIN);
  });

  it("Q2: lớp đã đặt lịch: trong giờ (từ 30 phút trước) thì dùng buổi đó, không tạo buổi mới", async () => {
    const f = await setupQr("q2");
    const [first] = await schedule(f);

    const prep = await prepareQrSession(f.owner, f.sectionId, prisma, later(-30 * MIN));
    expect(prep.choice).toMatchObject({ kind: "meetings", meetings: [{ id: first!.id, seq: 1, adhoc: false }] });
    await expect(open(f.owner, f.sectionId, { meetingId: first!.id }, later(121 * MIN))).rejects.toMatchObject({ code: "meeting_not_now" });
    await expect(open(f.owner, f.sectionId, { meetingId: "khong-co" })).rejects.toMatchObject({ code: "meeting_not_now" });

    expect((await open(f.owner, f.sectionId)).meetingId).toBe(first!.id);
    expect(await meetingsOf(f.sectionId)).toHaveLength(2);
  });

  it("Q2: lớp đã đặt lịch mà ngoài giờ: tự tạo một buổi riêng không có số thứ tự, các buổi trong lịch giữ nguyên", async () => {
    const f = await setupQr("q2b");
    const before = await schedule(f);
    expect((await prepareQrSession(f.owner, f.sectionId, prisma, later(-31 * MIN))).choice).toEqual({ kind: "adhoc", scheduled: true });
    expect((await prepareQrSession(f.owner, f.sectionId, prisma, later(121 * MIN))).choice).toEqual({ kind: "adhoc", scheduled: true });

    const { meetingId } = await open(f.owner, f.sectionId, {}, later(121 * MIN));
    const made = await prisma.classMeeting.findUniqueOrThrow({ where: { id: meetingId } });
    expect([made.adhoc, made.seq, made.startsAt.getTime()]).toEqual([true, null, later(121 * MIN).getTime()]);
    const after = (await meetingsOf(f.sectionId)).filter((m) => !m.adhoc);
    expect(after.map((m) => [m.id, m.seq, m.startsAt.getTime()])).toEqual(before.map((m) => [m.id, m.seq, m.startsAt.getTime()]));

    // Mở lại trong lúc buổi tự tạo còn hiệu lực thì dùng lại nó, không sinh thêm buổi.
    expect((await prepareQrSession(f.owner, f.sectionId, prisma, later(130 * MIN))).choice).toMatchObject({
      kind: "meetings",
      meetings: [{ id: meetingId, adhoc: true }],
    });
  });

  it("lớp đã đặt lịch, ngoài giờ: người chỉ dạy không phụ trách lớp vẫn không tự tạo được buổi", async () => {
    const f = await setupQr("q2c");
    const [first] = await schedule(f);
    const teacher = await addTeacher(f.courseId, "q2c");
    await prisma.classMeeting.update({ where: { id: first!.id }, data: { plannedTeacherId: teacher } });
    await expect(open(teacher, f.sectionId, {}, later(121 * MIN))).rejects.toMatchObject({ code: "adhoc_not_allowed" });
    expect(await meetingsOf(f.sectionId)).toHaveLength(2);
  });

  it("buổi đã huỷ không dùng được; nhiều buổi đang diễn ra thì phải chọn", async () => {
    const f = await setupQr("many");
    const [first] = await schedule(f);
    const extra = await prisma.classMeeting.create({ data: { sectionId: f.sectionId, startsAt: later(15 * MIN), endsAt: later(75 * MIN) } });
    await expect(open(f.owner, f.sectionId)).rejects.toMatchObject({ code: "validation_failed", details: "meeting_required" });
    expect((await open(f.owner, f.sectionId, { meetingId: extra.id })).meetingId).toBe(extra.id);

    await prisma.classMeeting.update({ where: { id: first!.id }, data: { status: "cancelled" } });
    await expect(open(f.owner, f.sectionId, { meetingId: first!.id })).rejects.toMatchObject({ code: "meeting_not_now" });
  });

  it("Q3: người ngoài không mở được; người chỉ dạy không mở được nhóm chưa xếp lớp; giảng viên phụ trách lớp tự tạo được buổi", async () => {
    const f = await setupQr("q3");
    await expect(prepareQrSession(f.outsider, f.sectionId, prisma, T0)).rejects.toMatchObject({ code: "forbidden" });
    await expect(open(f.outsider, f.sectionId)).rejects.toMatchObject({ code: "forbidden" });

    const teacher = await addTeacher(f.courseId, "q3");
    await expect(open(teacher, f.sectionId)).rejects.toMatchObject({ code: "forbidden" });
    await prisma.courseSection.update({ where: { id: f.sectionId }, data: { instructorId: teacher } });
    const defaultId = await resolveDefaultSectionId(f.courseId, prisma);
    await expect(prepareQrSession(teacher, defaultId, prisma, T0)).rejects.toMatchObject({ code: "forbidden" });
    await expect(open(teacher, defaultId)).rejects.toMatchObject({ code: "forbidden" });
    expect(await meetingsOf(defaultId)).toHaveLength(0);

    expect((await prepareQrSession(teacher, f.sectionId, prisma, T0)).choice.kind).toBe("adhoc");
    const { meetingId } = await open(teacher, f.sectionId);
    expect((await prisma.classMeeting.findUniqueOrThrow({ where: { id: meetingId } })).adhoc).toBe(true);
  });

  it("người chỉ dạy mở được đúng buổi xếp cho mình, không tự tạo được khi không phụ trách lớp", async () => {
    const f = await setupQr("assigned");
    const teacher = await addTeacher(f.courseId, "assigned");
    const mine = await prisma.classMeeting.create({
      data: { sectionId: f.sectionId, plannedTeacherId: teacher, startsAt: T0, endsAt: later(60 * MIN) },
    });
    await expect(open(teacher, f.sectionId, {}, later(3 * 60 * MIN))).rejects.toMatchObject({ code: "adhoc_not_allowed" });
    const other = await prisma.classMeeting.create({ data: { sectionId: f.sectionId, startsAt: T0, endsAt: later(60 * MIN) } });
    await expect(open(teacher, f.sectionId, { meetingId: other.id })).rejects.toMatchObject({ code: "meeting_not_now" });
    expect((await open(teacher, f.sectionId)).meetingId).toBe(mine.id);
  });

  it("Q22: khoá chưa chia lớp: mở được cho lớp mặc định, label 'Cả khoá'; có lớp khác thì 'Chưa xếp lớp'", async () => {
    const owner = await makeUser("qr-q22-o@e.com");
    const { courseId } = await createCourse(owner, { title: "t q22", description: "d", slug: "qr-q22" });
    const defaultId = await resolveDefaultSectionId(courseId, prisma);
    const prep = await prepareQrSession(owner, defaultId, prisma, T0);
    expect(prep.section).toMatchObject({ label: "Cả khoá", isDefault: true });
    expect(prep.choice.kind).toBe("adhoc");
    await expect(open(owner, defaultId)).resolves.toHaveProperty("sessionId");

    await prisma.courseSection.create({ data: { courseId, name: "Lớp B" } });
    expect((await prepareQrSession(owner, defaultId, prisma, T0)).section.label).toBe("Chưa xếp lớp");
  });

  it("mỗi buổi một phiên đang chạy", async () => {
    const f = await setupQr("running");
    await openOne(f);
    await expect(openOne(f, undefined, later(MIN))).rejects.toMatchObject({ code: "session_running" });
  });

  it("bấm mở hai lần cùng lúc chỉ tạo một buổi và một phiên", async () => {
    const f = await setupQr("double");
    const results = await Promise.allSettled([openOne(f), openOne(f)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ code: "session_running" });
    expect(await meetingsOf(f.sectionId)).toHaveLength(1);
  });
});

describe("câu hỏi từ ngân hàng", () => {
  const mcq = { options: [{ id: "a", label: "Hà Nội", isCorrect: true }, { id: "b", label: "Huế", isCorrect: false }] };

  async function bankWith(ownerUserId: string, courseId: string | null, visibility: "private" | "course") {
    const bank = await prisma.questionBank.create({ data: { ownerUserId, courseId, visibility, name: `NH ${visibility}` } });
    const q = await prisma.bankQuestion.create({ data: { bankId: bank.id, type: "mcq", prompt: "Thủ đô?", config: mcq, points: 2 } });
    const essay = await prisma.bankQuestion.create({ data: { bankId: bank.id, type: "essay", prompt: "Viết", config: {} } });
    const old = await prisma.bankQuestion.create({ data: { bankId: bank.id, type: "mcq", prompt: "Thủ đô cũ?", config: mcq, status: "archived" } });
    return { bankId: bank.id, questionId: q.id, essayId: essay.id, archivedId: old.id };
  }

  it("chỉ liệt kê câu chấm tự động còn dùng, lọc theo chữ", async () => {
    const f = await setupQr("banklist");
    const b = await bankWith(f.owner, f.courseId, "course");
    expect(await listQrBankQuestions(f.owner, f.sectionId, b.bankId)).toEqual([{ id: b.questionId, type: "mcq", prompt: "Thủ đô?" }]);
    expect(await listQrBankQuestions(f.owner, f.sectionId, b.bankId, "THỦ")).toHaveLength(1);
    expect(await listQrBankQuestions(f.owner, f.sectionId, b.bankId, "zzz")).toEqual([]);
    expect((await prepareQrSession(f.owner, f.sectionId, prisma, T0)).banks).toEqual([{ id: b.bankId, name: "NH course", questionCount: 1 }]);
  });

  it("câu ngân hàng được chụp lại: sửa ngân hàng sau không đổi phiên", async () => {
    const f = await setupQr("snapshot");
    const b = await bankWith(f.owner, null, "private");
    const { sessionId } = await open(f.owner, f.sectionId, { bankQuestionIds: [b.questionId, b.questionId] });
    await prisma.bankQuestion.update({ where: { id: b.questionId }, data: { prompt: "đã sửa", points: 9 } });
    const s = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(s.questions).toEqual([
      { id: b.questionId, type: "mcq", prompt: "Thủ đô?", config: mcq, points: 2, bankQuestionId: b.questionId },
      expect.objectContaining({ prompt: "1+1?", bankQuestionId: null }),
    ]);
  });

  it("ngân hàng người khác bị từ chối; ngân hàng chung của đúng khoá thì dùng được", async () => {
    const f = await setupQr("banks");
    const teacher = await addTeacher(f.courseId, "banks");
    await prisma.courseSection.update({ where: { id: f.sectionId }, data: { instructorId: teacher } });
    const private_ = await bankWith(f.owner, f.courseId, "private");
    const shared = await bankWith(f.owner, f.courseId, "course");
    const { courseId: otherCourse } = await createCourse(f.owner, { title: "t khác", description: "d", slug: "qr-banks-2" });
    await prisma.courseInstructor.create({ data: { courseId: otherCourse, userId: teacher, role: "non-editing-teacher" } });
    const elsewhere = await bankWith(f.owner, otherCourse, "course");

    for (const b of [private_, elsewhere]) {
      await expect(listQrBankQuestions(teacher, f.sectionId, b.bankId)).rejects.toMatchObject({ code: "bank_not_found" });
      await expect(open(teacher, f.sectionId, { bankQuestionIds: [b.questionId] })).rejects.toMatchObject({ code: "bank_not_found" });
    }
    expect((await prepareQrSession(teacher, f.sectionId, prisma, T0)).banks.map((b) => b.id)).toEqual([shared.bankId]);
    await expect(open(teacher, f.sectionId, { bankQuestionIds: [shared.essayId] })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(open(teacher, f.sectionId, { bankQuestionIds: [shared.archivedId] })).rejects.toMatchObject({ code: "validation_failed" });
    await expect(open(teacher, f.sectionId, { bankQuestionIds: [shared.questionId] })).resolves.toHaveProperty("sessionId");
  });

  it("phải có từ 1 đến 20 câu", async () => {
    const f = await setupQr("count");
    await expect(openQrSession(f.owner, { sectionId: f.sectionId }, prisma, T0)).rejects.toMatchObject({ code: "validation_failed" });
    await expect(openOne(f, undefined, T0, Array.from({ length: 21 }, () => QUICK))).rejects.toMatchObject({ code: "validation_failed" });
    expect(await meetingsOf(f.sectionId)).toHaveLength(0);
  });
});

describe("sự kiện và màn chiếu", () => {
  it("Q16: phát attendance.qr.opened và class.meeting.adhoc_added; payload không chứa chữ câu hỏi", async () => {
    const f = await setupQr("q16");
    const { sessionId, meetingId } = await openOne(f);
    const events = await prisma.learningEvent.findMany({
      where: { courseId: f.courseId, eventType: { in: ["attendance.qr.opened", "class.meeting.adhoc_added"] } },
      orderBy: { eventType: "asc" },
    });
    const ref = { meetingId, sectionId: f.sectionId, courseId: f.courseId };
    expect(events.map((e) => [e.eventType, e.userId, e.payload])).toEqual([
      ["attendance.qr.opened", f.owner, { sessionId, ...ref, questionCount: 1, perStudent: 1, durationSec: 30, intakeMin: 5, minCorrect: 0, requireRescan: false }],
      ["class.meeting.adhoc_added", f.owner, ref],
    ]);
    expect(JSON.stringify(events.map((e) => e.payload))).not.toContain("1+1?");
  });

  it("màn chiếu trả mã kiểm được bằng secret, không trả secret hay tên", async () => {
    const f = await setupQr("projector");
    const { sessionId } = await openOne(f);
    const { secret } = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    const view = await getQrProjector(f.owner, sessionId, prisma, later(1000));
    expect(view).toMatchObject({
      phase: "open",
      sectionLabel: "Lớp A",
      meetingStartsAt: T0.toISOString(),
      intakeRemainingMs: 5 * MIN - 1000,
      counts: { roster: 3, present: 0, working: 0, toCheck: 0 },
    });
    expect(view.code!.remainingMs).toBe(19_000);
    expect(verifyQrCode(secret, sessionId, view.code!, later(1000))).toBe(true);
    const json = JSON.stringify(view);
    for (const hidden of [secret, "Nguyễn", "Bình", "Trần"]) expect(json).not.toContain(hidden);

    expect(await getQrProjector(f.owner, sessionId, prisma, later(6 * MIN))).toMatchObject({ phase: "submit_only", intakeRemainingMs: 0, code: expect.anything() });
    expect(await getQrProjector(f.owner, sessionId, prisma, later(9 * MIN))).toMatchObject({ phase: "ended", code: null });
    await expect(getQrProjector(f.an, sessionId, prisma, T0)).rejects.toMatchObject({ code: "forbidden" });
    await expect(getQrProjector(f.owner, "khong-co", prisma, T0)).rejects.toMatchObject({ code: "session_not_found" });
  });

  it("+2 phút cộng từ mốc muộn hơn giữa bây giờ và hạn cũ", async () => {
    const f = await setupQr("extend");
    const { sessionId } = await openOne(f);
    await expect(extendQrIntake(f.an, sessionId, prisma, T0)).rejects.toMatchObject({ code: "forbidden" });
    expect((await extendQrIntake(f.owner, sessionId, prisma, later(MIN))).intakeClosesAt).toBe(later(7 * MIN).toISOString());
    expect((await extendQrIntake(f.owner, sessionId, prisma, later(8 * MIN))).intakeClosesAt).toBe(later(10 * MIN).toISOString());
    await expect(extendQrIntake(f.owner, sessionId, prisma, later(20 * MIN))).rejects.toMatchObject({ code: "session_closed" });
  });

  it("qrPhase: open → submit_only trong 180 s sau hạn hoặc còn lượt dở (hạn + 5 s) → ended; endedAt → ended", () => {
    const s = { intakeClosesAt: T0, endedAt: null };
    expect(qrPhase(s, [], later(-1))).toBe("open");
    expect(qrPhase(s, [], T0)).toBe("submit_only");
    expect(qrPhase(s, [], later(180_000))).toBe("submit_only");
    expect(qrPhase(s, [], later(180_001))).toBe("ended");
    expect(qrPhase(s, [later(600_000)], later(605_000))).toBe("submit_only");
    expect(qrPhase(s, [later(600_000)], later(605_001))).toBe("ended");
    expect(qrPhase({ intakeClosesAt: T0, endedAt: later(-1000) }, [later(600_000)], later(-2000))).toBe("ended");
  });
});
