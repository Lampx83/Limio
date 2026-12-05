/**
 * CENTER.C2-QR — lượt của sinh viên và ghi điểm danh (Q4–Q14, Q16, Q24 trong docs/superpowers/specs/2026-12-03-diem-danh-qr-design.md).
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { markAttendance } from "../attendance";
import { setClassSchedule } from "../classSchedule";
import { enterQr, getQrStudentState, rescanQr, saveQrAnswer, startQrAttempt, submitQrAttempt } from "../qrAttendance/attempts";
import { finalizeDueQr } from "../qrAttendance/close";
import { hashQrDevice, qrSlot, signQrCode } from "../qrAttendance/code";
import { endQrSession, openQrSession } from "../qrAttendance/sessions";
import { MIN, QUICK, T0, later, openOne, setupQr } from "./qrFixture";

async function codeAt(sessionId: string, now: Date) {
  const { secret } = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
  const slot = qrSlot(now);
  return { slot, sig: signQrCode(secret, sessionId, slot) };
}

async function scan(sessionId: string, userId: string | null, dev: string, now: Date) {
  return enterQr({ sessionId, ...(await codeAt(sessionId, now)), deviceHash: hashQrDevice(dev), userId }, prisma, now);
}

/** Quét như người chưa đăng nhập, trả thiết bị kèm vé. */
async function device(sessionId: string, dev: string, now: Date) {
  const r = await scan(sessionId, null, dev, now);
  if (r.kind !== "ticket") throw new Error("không có vé");
  return { deviceHash: hashQrDevice(dev), ticket: r.ticket };
}

const start = (userId: string, sessionId: string, d: { deviceHash: string; ticket?: string }, now: Date) =>
  startQrAttempt(userId, sessionId, d, prisma, now);

async function join(sessionId: string, userId: string, dev: string, now: Date = T0) {
  const d = await device(sessionId, dev, now);
  const { attemptId } = await start(userId, sessionId, d, now);
  return { attemptId, ...d };
}

const state = (userId: string, sessionId: string, d: { deviceHash: string; ticket?: string }, now: Date) =>
  getQrStudentState(userId, sessionId, d, prisma, now);

async function questionIds(attemptId: string) {
  return (await prisma.qrAttendanceAttempt.findUniqueOrThrow({ where: { id: attemptId } })).questionIds as string[];
}

/** Trả lời mọi câu soạn nhanh của lượt: đúng (o1) hoặc sai (o2). */
async function answers(attemptId: string, right = true) {
  return Object.fromEntries((await questionIds(attemptId)).map((id) => [id, { optionIds: [right ? "o1" : "o2"] }]));
}

const submit = (userId: string, sessionId: string, deviceHash: string, body: Record<string, unknown>, now: Date) =>
  submitQrAttempt(userId, sessionId, deviceHash, body, prisma, now);

const attendanceOf = (userId: string) => prisma.studentAttendance.findFirst({ where: { userId } });
const attemptRow = (attemptId: string) => prisma.qrAttendanceAttempt.findUniqueOrThrow({ where: { id: attemptId } });
const eventsOf = (courseId: string, eventType: string) => prisma.learningEvent.findMany({ where: { courseId, eventType }, orderBy: { id: "asc" } });

const THREE = ["một", "hai", "ba"].map((prompt) => ({ ...QUICK, prompt }));

describe("quét mã và vào làm", () => {
  it("Q4: mã quá hạn bị từ chối, không tạo lượt", async () => {
    const f = await setupQr("a-q4");
    const { sessionId } = await openOne(f);
    const old = await codeAt(sessionId, T0);
    const enter = (c: { slot: number; sig: string }, now: Date) => enterQr({ sessionId, ...c, deviceHash: "h", userId: f.an }, prisma, now);
    await expect(enter(old, later(26_000))).rejects.toMatchObject({ code: "code_expired" });
    await expect(enter({ slot: old.slot, sig: "x".repeat(16) }, T0)).rejects.toMatchObject({ code: "code_expired" });
    await expect(enter(old, later(24_000))).resolves.toMatchObject({ kind: "ticket" });
    await expect(enterQr({ sessionId: "khong-co", ...old, deviceHash: "h", userId: null }, prisma, T0)).rejects.toMatchObject({ code: "session_not_found" });
    expect(await prisma.qrAttendanceAttempt.count({ where: { sessionId } })).toBe(0);
  });

  it("Q5: quét khi chưa đăng nhập, 179 s sau bắt đầu được; 181 s → ticket_expired", async () => {
    const f = await setupQr("a-q5");
    const { sessionId } = await openOne(f);
    const an = await device(sessionId, "m-an", T0);
    const binh = await device(sessionId, "m-binh", T0);
    expect(await state(f.an, sessionId, an, later(179_000))).toEqual({ state: "ready", sectionName: "Lớp A", questionCount: 1, durationSec: 30, requireRescan: false });
    await expect(start(f.an, sessionId, an, later(179_000))).resolves.toHaveProperty("attemptId");
    expect(await state(f.binh, sessionId, binh, later(181_000))).toEqual({ state: "need_scan" });
    await expect(start(f.binh, sessionId, binh, later(181_000))).rejects.toMatchObject({ code: "ticket_expired" });
    expect(await state(f.binh, sessionId, { deviceHash: "h" }, later(6 * MIN))).toEqual({ state: "closed" });
  });

  it("Q6: người ngoài lớp → not_in_section", async () => {
    const f = await setupQr("a-q6");
    const { sessionId } = await openOne(f);
    const d = await device(sessionId, "m-x", T0);
    expect(await state(f.outsider, sessionId, d, T0)).toEqual({ state: "not_in_section", sectionName: "Lớp A" });
    await expect(start(f.outsider, sessionId, d, T0)).rejects.toMatchObject({ code: "not_in_section" });
    expect(await prisma.qrAttendanceDevice.count({ where: { deviceHash: d.deviceHash } })).toBe(0);
  });

  it("Q7: máy của An, Bình dùng → device_taken, ghi lần chặn; vẫn bị chặn ở phiên sau của buổi", async () => {
    const f = await setupQr("a-q7");
    const { sessionId, meetingId } = await openOne(f);
    await join(sessionId, f.an, "chung");
    await expect(join(sessionId, f.binh, "chung", later(1000))).rejects.toMatchObject({ code: "device_taken" });
    const blocks = await prisma.qrAttendanceDeviceBlock.findMany({ where: { sessionId } });
    expect(blocks).toMatchObject([{ userId: f.binh, ownerUserId: f.an, deviceHash: hashQrDevice("chung") }]);
    const events = await eventsOf(f.courseId, "attendance.qr.device_blocked");
    expect(events.map((e) => [e.userId, e.payload])).toEqual([[f.binh, { sessionId, meetingId, sectionId: f.sectionId, courseId: f.courseId }]]);
    expect(await prisma.qrAttendanceAttempt.count({ where: { userId: f.binh } })).toBe(0);

    await endQrSession(f.owner, sessionId, prisma, later(MIN));
    const second = await openOne(f, undefined, later(2 * MIN));
    expect(second.meetingId).toBe(meetingId);
    await expect(join(second.sessionId, f.binh, "chung", later(2 * MIN))).rejects.toMatchObject({ code: "device_taken" });
    expect(await prisma.qrAttendanceDeviceBlock.count({ where: { userId: f.binh } })).toBe(2);
  });

  it("Review 1: hai startQrAttempt song song → cùng một lượt", async () => {
    const f = await setupQr("a-r1");
    const { sessionId } = await openOne(f);
    const d = await device(sessionId, "m", T0);
    const [a, b] = await Promise.all([start(f.an, sessionId, d, T0), start(f.an, sessionId, d, T0)]);
    expect(a.attemptId).toBe(b.attemptId);
    expect(await prisma.qrAttendanceAttempt.count({ where: { sessionId } })).toBe(1);
  });

  it("lượt đang làm không tiếp tục được trên máy khác", async () => {
    const f = await setupQr("a-dev");
    const { sessionId } = await openOne(f);
    const a = await join(sessionId, f.an, "m1");
    const other = await device(sessionId, "m2", T0);
    await expect(start(f.an, sessionId, other, T0)).rejects.toMatchObject({ code: "attempt_other_device" });
    await expect(state(f.an, sessionId, other, T0)).rejects.toMatchObject({ code: "attempt_other_device" });
    await expect(saveQrAnswer(f.an, sessionId, other.deviceHash, { questionId: (await questionIds(a.attemptId))[0]!, answer: {} }, prisma, T0)).rejects.toMatchObject({ code: "attempt_other_device" });
    await expect(submit(f.an, sessionId, other.deviceHash, {}, T0)).rejects.toMatchObject({ code: "attempt_other_device" });
    await expect(submit(f.binh, sessionId, a.deviceHash, {}, T0)).rejects.toMatchObject({ code: "attempt_not_found" });
  });
});

describe("làm bài và nộp", () => {
  it("Q8: chọn 3 làm 2: nhận 2 câu; tải lại giữ câu, câu trả lời và đồng hồ", async () => {
    const f = await setupQr("a-q8");
    const { sessionId } = await openOne(f, { perStudent: 2 }, T0, THREE);
    const a = await join(sessionId, f.an, "m");
    const first = await state(f.an, sessionId, a, T0);
    if (first.state !== "working") throw new Error(first.state);
    expect(first.questions).toHaveLength(2);
    expect(first.remainingMs).toBe(60_000);
    expect(JSON.stringify(first)).not.toContain("isCorrect");

    const qid = first.questions[0]!.id;
    await saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: qid, answer: { optionIds: ["o2"] } }, prisma, later(5000));
    const again = await state(f.an, sessionId, { deviceHash: a.deviceHash }, later(10_000));
    expect(again).toMatchObject({ state: "working", remainingMs: 50_000, answers: { [qid]: { optionIds: ["o2"] } } });
    if (again.state !== "working") throw new Error(again.state);
    expect(again.questions).toEqual(first.questions);

    const notMine = ((await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } })).questions as Array<{ id: string }>)
      .map((q) => q.id)
      .find((id) => !first.questions.some((q) => q.id === id))!;
    await expect(saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: notMine, answer: {} }, prisma, later(5000))).rejects.toMatchObject({ code: "validation_failed" });
    await expect(saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: qid, answer: "x".repeat(6000) }, prisma, later(5000))).rejects.toMatchObject({ code: "validation_failed" });
    await expect(saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: qid }, prisma, later(5000))).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("Review 4: hai câu lưu cùng lúc đều còn", async () => {
    const f = await setupQr("a-r4");
    const { sessionId } = await openOne(f, undefined, T0, THREE);
    const a = await join(sessionId, f.an, "m");
    const ids = await questionIds(a.attemptId);
    await Promise.all(ids.map((questionId) => saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId, answer: { optionIds: ["o1"] } }, prisma, T0)));
    expect(Object.keys((await attemptRow(a.attemptId)).answers as object).sort()).toEqual([...ids].sort());
  });

  it("Q9: lưu sau hạn quá 5 giây bị từ chối; không gửi nộp thì máy chủ chốt bằng bài đã lưu", async () => {
    const f = await setupQr("a-q9");
    const { sessionId } = await openOne(f);
    const a = await join(sessionId, f.an, "m");
    const [qid] = await questionIds(a.attemptId);
    const save = (optionId: string, now: Date) => saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: qid, answer: { optionIds: [optionId] } }, prisma, now);
    await save("o1", later(35_000));
    await expect(save("o2", later(35_001))).rejects.toMatchObject({ code: "attempt_closed" });
    await expect(submit(f.an, sessionId, a.deviceHash, {}, later(35_001))).rejects.toMatchObject({ code: "attempt_closed" });

    expect(await finalizeDueQr({ sessionId }, prisma, later(35_000))).toEqual({ closedAttempts: 0, endedSessions: 0 });
    expect((await finalizeDueQr({ sessionId }, prisma, later(35_001))).closedAttempts).toBe(1);
    expect(await attemptRow(a.attemptId)).toMatchObject({ submittedAt: later(30_000), autoSubmitted: true, correctCount: 1, passed: true });
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present", method: "qr", markedById: f.owner });
    await expect(submit(f.an, sessionId, a.deviceHash, {}, later(36_000))).rejects.toMatchObject({ code: "attempt_closed" });
    expect(await state(f.an, sessionId, a, later(36_000))).toEqual({ state: "done", result: "present", correctCount: 1, total: 1 });
  });

  it("Q10: tối thiểu 0 thì nộp sai vẫn có mặt; tối thiểu 1 mà sai thì không ghi gì", async () => {
    const f = await setupQr("a-q10");
    const { sessionId } = await openOne(f);
    const a = await join(sessionId, f.an, "m");
    expect(await submit(f.an, sessionId, a.deviceHash, { answers: await answers(a.attemptId, false) }, later(5000))).toEqual({ passed: true, correctCount: 0, total: 1 });
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present" });

    const g = await setupQr("a-q10b");
    const strict = await openOne(g, { minCorrect: 1 });
    const b = await join(strict.sessionId, g.an, "m");
    const wrong = { answers: await answers(b.attemptId, false) };
    const result = { passed: false, correctCount: 0, total: 1 };
    expect(await submit(g.an, strict.sessionId, b.deviceHash, wrong, later(5000))).toEqual(result);
    expect(await submit(g.an, strict.sessionId, b.deviceHash, { answers: await answers(b.attemptId) }, later(6000))).toEqual(result);
    expect(await attendanceOf(g.an)).toBeNull();
    expect(await state(g.an, strict.sessionId, b, later(7000))).toEqual({ state: "done", result: "failed", correctCount: 0, total: 1 });
  });

  it("Q11: bật quét lại: phải quét mã của chu kỳ sau, còn hiệu lực 60 giây", async () => {
    const f = await setupQr("a-q11");
    const { sessionId } = await openOne(f, { requireRescan: true, durationSec: 600 });
    const a = await join(sessionId, f.an, "m");
    const given = await answers(a.attemptId);
    await expect(submit(f.an, sessionId, a.deviceHash, { answers: given }, later(1000))).rejects.toMatchObject({ code: "rescan_required" });
    expect((await attemptRow(a.attemptId)).answers).toEqual(given);

    const rescan = async (now: Date) => rescanQr(f.an, sessionId, a.deviceHash, await codeAt(sessionId, now), prisma, now);
    await expect(rescan(later(5000))).rejects.toMatchObject({ code: "rescan_same_cycle" });
    await expect(rescanQr(f.an, sessionId, a.deviceHash, await codeAt(sessionId, later(20_000)), prisma, later(50_000))).rejects.toMatchObject({ code: "code_expired" });
    expect(await rescan(later(20_000))).toEqual({ proofMs: 60_000 });
    await expect(submit(f.an, sessionId, a.deviceHash, {}, later(80_001))).rejects.toMatchObject({ code: "rescan_required" });
    expect(await state(f.an, sessionId, a, later(80_001))).toMatchObject({ state: "working", requireRescan: true, rescanProofMs: 0 });

    // Quét bằng camera điện thoại trong cùng trình duyệt cũng là quét lại.
    expect(await scan(sessionId, f.an, "m", later(100_000))).toEqual({ kind: "rescanned" });
    expect(await state(f.an, sessionId, a, later(101_000))).toMatchObject({ rescanProofMs: 59_000 });
    expect(await submit(f.an, sessionId, a.deviceHash, {}, later(101_000))).toMatchObject({ passed: true, correctCount: 1 });
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present" });
  });

  it("Q11: bật quét lại mà để hết giờ thì là chưa nộp, không ghi gì", async () => {
    const f = await setupQr("a-q11b");
    const { sessionId } = await openOne(f, { requireRescan: true });
    const a = await join(sessionId, f.an, "m");
    await saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: (await questionIds(a.attemptId))[0]!, answer: { optionIds: ["o1"] } }, prisma, T0);
    expect(await state(f.an, sessionId, a, later(MIN))).toEqual({ state: "done", result: "not_submitted", correctCount: 1, total: 1 });
    expect(await attemptRow(a.attemptId)).toMatchObject({ submittedAt: null, passed: false });
    expect(await attendanceOf(f.an)).toBeNull();
    expect(await eventsOf(f.courseId, "attendance.qr.attempt_submitted")).toHaveLength(0);
  });

  it("không bắt quét lại thì quét lần nữa trong cùng chu kỳ chỉ là mở lại bài", async () => {
    const f = await setupQr("a-resume");
    const { sessionId } = await openOne(f);
    await join(sessionId, f.an, "m");
    expect(await scan(sessionId, f.an, "m", later(1000))).toEqual({ kind: "rescanned" });
  });
});

describe("ghi vào điểm danh", () => {
  it("Q12: dòng Vắng đánh tay giữ nguyên, sinh viên thấy là mâu thuẫn", async () => {
    const f = await setupQr("a-q12");
    const { sessionId, meetingId } = await openOne(f);
    await markAttendance(f.owner, meetingId, { entries: [{ userId: f.an, status: "absent" }] }, prisma, T0);
    const a = await join(sessionId, f.an, "m");
    expect((await submit(f.an, sessionId, a.deviceHash, {}, later(1000))).passed).toBe(true);
    expect(await attendanceOf(f.an)).toMatchObject({ status: "absent", method: "manual" });
    expect(await state(f.an, sessionId, a, later(2000))).toMatchObject({ state: "done", result: "conflict" });
  });

  it("Q13: bắt đầu sau giờ bắt đầu buổi hơn 15 phút thì ghi Muộn", async () => {
    const f = await setupQr("a-q13");
    const { sessionId } = await openOne(f, { intakeMin: 30 });
    const a = await join(sessionId, f.an, "m1", later(15 * MIN));
    await submit(f.an, sessionId, a.deviceHash, {}, later(15 * MIN + 1000));
    const b = await join(sessionId, f.binh, "m2", later(15 * MIN + 1000));
    await submit(f.binh, sessionId, b.deviceHash, {}, later(15 * MIN + 2000));
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present" });
    expect(await attendanceOf(f.binh)).toMatchObject({ status: "late" });
    expect(await state(f.binh, sessionId, b, later(16 * MIN))).toMatchObject({ state: "done", result: "late" });
  });

  it("Q13: giảng viên mở mã trễ 20 phút không làm cả lớp bị muộn", async () => {
    const f = await setupQr("a-q13b");
    const plan = { startDate: "2026-12-07", totalMeetings: 1, slots: [{ weekday: 1, startTime: "08:00", durationMin: 120 }] };
    await setClassSchedule(f.owner, f.sectionId, plan, prisma, new Date("2026-11-30T03:00:00.000Z"));
    const first = await openOne(f, undefined, later(20 * MIN));
    const a = await join(first.sessionId, f.an, "m1", later(20 * MIN));
    await submit(f.an, first.sessionId, a.deviceHash, {}, later(20 * MIN + 1000));
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present" });

    // Mốc là phiên QR đầu tiên của buổi, không phải phiên đang làm.
    await endQrSession(f.owner, first.sessionId, prisma, later(30 * MIN));
    const second = await openOne(f, undefined, later(40 * MIN));
    const b = await join(second.sessionId, f.binh, "m2", later(40 * MIN));
    await submit(f.binh, second.sessionId, b.deviceHash, {}, later(40 * MIN + 1000));
    expect(await attendanceOf(f.binh)).toMatchObject({ status: "late" });
  });

  it("Q24: dòng ghi vắng bằng nút được đổi khi đạt; dòng giảng viên tự đặt giữ nguyên", async () => {
    const f = await setupQr("a-q24");
    const { sessionId, meetingId } = await openOne(f);
    await prisma.studentAttendance.create({ data: { meetingId, userId: f.an, status: "absent", method: "bulk_absent" } });
    await prisma.studentAttendance.create({ data: { meetingId, userId: f.binh, status: "excused", method: "manual" } });
    for (const [userId, dev] of [[f.an, "m1"], [f.binh, "m2"]] as const) {
      const j = await join(sessionId, userId, dev);
      await submit(userId, sessionId, j.deviceHash, {}, later(1000));
    }
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present", method: "qr", markedById: f.owner });
    expect(await attendanceOf(f.binh)).toMatchObject({ status: "excused", method: "manual" });
    const marked = await eventsOf(f.courseId, "attendance.student.marked");
    expect(marked.map((e) => [e.userId, e.payload])).toEqual([[f.an, expect.objectContaining({ status: "present", previousStatus: "absent", method: "qr" })]]);
  });

  it("đã có mặt thì phiên sau báo already_present", async () => {
    const f = await setupQr("a-present");
    const first = await openOne(f);
    const a = await join(first.sessionId, f.an, "m");
    await submit(f.an, first.sessionId, a.deviceHash, {}, later(1000));
    await endQrSession(f.owner, first.sessionId, prisma, later(MIN));
    const second = await openOne(f, undefined, later(2 * MIN));
    const d = await device(second.sessionId, "m", later(2 * MIN));
    expect(await state(f.an, second.sessionId, d, later(2 * MIN))).toEqual({ state: "already_present" });
    await expect(start(f.an, second.sessionId, d, later(2 * MIN))).rejects.toMatchObject({ code: "already_present" });
  });

  it("Q16: phát attempt_submitted và student.marked; payload không mang câu trả lời hay mã máy", async () => {
    const f = await setupQr("a-q16");
    const { sessionId, meetingId } = await openOne(f);
    const a = await join(sessionId, f.an, "may-bi-mat");
    await submit(f.an, sessionId, a.deviceHash, { answers: await answers(a.attemptId) }, later(1000));
    const ref = { sessionId, meetingId, sectionId: f.sectionId, courseId: f.courseId };
    const [done] = await eventsOf(f.courseId, "attendance.qr.attempt_submitted");
    expect([done!.userId, done!.eventKey, done!.payload]).toEqual([
      f.an,
      `attendance.qr.attempt_submitted:${a.attemptId}`,
      { ...ref, attemptId: a.attemptId, correctCount: 1, total: 1, passed: true, auto: false },
    ]);
    const marked = await eventsOf(f.courseId, "attendance.student.marked");
    expect(marked[0]!.payload).toMatchObject({ meetingId, status: "present", previousStatus: null, markedById: f.owner, method: "qr" });
    const json = JSON.stringify([done!.payload, marked[0]!.payload]);
    for (const hidden of ["optionIds", a.deviceHash, "may-bi-mat", "1+1?"]) expect(json).not.toContain(hidden);
  });
});

describe("đóng phiên", () => {
  it("Q14: hết giờ nhận người: quét mới bị từ chối, người đã quét vẫn bắt đầu và nộp được", async () => {
    const f = await setupQr("a-q14");
    const { sessionId } = await openOne(f);
    const binh = await device(sessionId, "m2", later(5 * MIN - 1000));
    await expect(scan(sessionId, f.chi, "m3", later(5 * MIN))).rejects.toMatchObject({ code: "intake_closed" });
    await start(f.binh, sessionId, binh, later(6 * MIN));
    await expect(submit(f.binh, sessionId, binh.deviceHash, {}, later(6 * MIN + 20_000))).resolves.toMatchObject({ passed: true });
  });

  it("Q14: bấm Kết thúc thì dừng ngay: lượt dở được chốt, vé và mã hết hiệu lực", async () => {
    const f = await setupQr("a-q14b");
    const { sessionId } = await openOne(f, { durationSec: 900, minCorrect: 1 });
    const a = await join(sessionId, f.an, "m1");
    await saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: (await questionIds(a.attemptId))[0]!, answer: { optionIds: ["o1"] } }, prisma, T0);
    const waiting = await device(sessionId, "m2", later(MIN));
    await expect(endQrSession(f.an, sessionId, prisma, later(2 * MIN))).rejects.toMatchObject({ code: "forbidden" });
    expect(await endQrSession(f.owner, sessionId, prisma, later(2 * MIN))).toEqual({ closedAttempts: 1 });
    expect(await attemptRow(a.attemptId)).toMatchObject({ submittedAt: later(2 * MIN), autoSubmitted: true, passed: true });
    expect(await attendanceOf(f.an)).toMatchObject({ status: "present" });
    await expect(start(f.binh, sessionId, waiting, later(2 * MIN))).rejects.toMatchObject({ code: "session_closed" });
    await expect(scan(sessionId, f.binh, "m2", later(2 * MIN))).rejects.toMatchObject({ code: "session_closed" });
    expect(await state(f.binh, sessionId, waiting, later(2 * MIN))).toEqual({ state: "closed" });
    expect(await endQrSession(f.owner, sessionId, prisma, later(3 * MIN))).toEqual({ closedAttempts: 0 });
    const ended = await eventsOf(f.courseId, "attendance.qr.ended");
    expect(ended.map((e) => [e.userId, e.payload])).toEqual([[f.owner, expect.objectContaining({ sessionId, manual: true, attempts: 1, passed: 1 })]]);
  });

  it("bật quét lại: bấm Kết thúc thì lượt dở là chưa nộp", async () => {
    const f = await setupQr("a-end-rescan");
    const { sessionId } = await openOne(f, { requireRescan: true });
    const a = await join(sessionId, f.an, "m");
    await endQrSession(f.owner, sessionId, prisma, later(1000));
    expect(await attemptRow(a.attemptId)).toMatchObject({ submittedAt: null, passed: false });
    expect(await attendanceOf(f.an)).toBeNull();
  });

  it("phiên hết hạn tự nhiên được đóng một lần, đúng thời điểm, và nhường chỗ cho phiên mới", async () => {
    const f = await setupQr("a-natural");
    const first = await openOne(f);
    const second = await openOne(f, undefined, later(30 * MIN));
    expect(second.meetingId).toBe(first.meetingId);
    const old = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: first.sessionId } });
    expect([old.endedAt, old.endedManually]).toEqual([later(8 * MIN), false]);
    await finalizeDueQr({ meetingId: first.meetingId }, prisma, later(31 * MIN));
    const ended = await eventsOf(f.courseId, "attendance.qr.ended");
    expect(ended.map((e) => e.payload)).toEqual([expect.objectContaining({ sessionId: first.sessionId, manual: false, attempts: 0, passed: 0 })]);
  });

  it("Review 2: huỷ buổi giữa phiên thì không vào, không lưu, không nộp, không ghi điểm danh", async () => {
    const f = await setupQr("a-r2");
    const { sessionId, meetingId } = await openOne(f);
    const a = await join(sessionId, f.an, "m1");
    const waiting = await device(sessionId, "m2", T0);
    const code = await codeAt(sessionId, later(1000));
    await prisma.classMeeting.update({ where: { id: meetingId }, data: { status: "cancelled" } });
    const closed = { code: "session_closed" };
    await expect(enterQr({ sessionId, ...code, deviceHash: "h", userId: null }, prisma, later(1000))).rejects.toMatchObject(closed);
    await expect(start(f.binh, sessionId, waiting, later(1000))).rejects.toMatchObject(closed);
    await expect(saveQrAnswer(f.an, sessionId, a.deviceHash, { questionId: (await questionIds(a.attemptId))[0]!, answer: {} }, prisma, later(1000))).rejects.toMatchObject(closed);
    await expect(submit(f.an, sessionId, a.deviceHash, {}, later(1000))).rejects.toMatchObject(closed);
    expect(await state(f.an, sessionId, a, later(1000))).toEqual({ state: "closed" });
    await finalizeDueQr({ sessionId }, prisma, later(30 * MIN));
    expect(await attendanceOf(f.an)).toBeNull();
  });

  it("openQrSession chốt lượt quá hạn của phiên cũ", async () => {
    const f = await setupQr("a-open-final");
    const first = await openOne(f);
    const a = await join(first.sessionId, f.an, "m");
    await openQrSession(f.owner, { sectionId: f.sectionId, quickQuestions: [QUICK] }, prisma, later(20 * MIN));
    expect(await attemptRow(a.attemptId)).toMatchObject({ autoSubmitted: true, passed: true });
  });
});
