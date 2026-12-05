/** CENTER.C2-QR — dữ liệu dùng chung cho test điểm danh QR: một lớp "Lớp A" chưa đặt lịch, ba sinh viên. */
import { prisma } from "@feedbackme/db";
import { createCourse } from "../courses";
import { enterQr, startQrAttempt, submitQrAttempt } from "../qrAttendance/attempts";
import { hashQrDevice, qrSlot, signQrCode } from "../qrAttendance/code";
import { openQrSession } from "../qrAttendance/sessions";
import { createCourseSection } from "../sections";
import { registerUser } from "../../auth/register";

const BASE = "http://localhost:3000";

/** Thứ hai 07/12/2026, 08:00 giờ Việt Nam. */
export const T0 = new Date("2026-12-07T01:00:00.000Z");
export const later = (ms: number, from: Date = T0) => new Date(from.getTime() + ms);
export const MIN = 60_000;

export const QUICK = {
  kind: "single" as const,
  prompt: "1+1?",
  options: [
    { label: "2", isCorrect: true },
    { label: "3", isCorrect: false },
  ],
};

export async function makeUser(email: string, displayName: string = email) {
  return (await registerUser({ email, password: "password1234", displayName }, BASE)).userId;
}

export async function setupQr(tag: string) {
  const owner = await makeUser(`qr-${tag}-o@e.com`);
  const { courseId } = await createCourse(owner, { title: `t ${tag}`, description: "d", slug: `qr-${tag}` });
  const { id: sectionId } = await createCourseSection(owner, courseId, { name: "Lớp A" });
  const [an, binh, chi, outsider] = await Promise.all([
    makeUser(`qr-${tag}-an@e.com`, "An Nguyễn"),
    makeUser(`qr-${tag}-binh@e.com`, "Bình Trần"),
    makeUser(`qr-${tag}-chi@e.com`, "Chi Lê"),
    makeUser(`qr-${tag}-x@e.com`, "Người Ngoài"),
  ]);
  for (const userId of [an, binh, chi])
    await prisma.enrollment.create({ data: { userId, courseId, sectionId, courseVersion: 1, enrolledAt: later(-24 * 60 * MIN) } });
  return { owner, courseId, sectionId, an, binh, chi, outsider };
}

export type QrFixture = Awaited<ReturnType<typeof setupQr>>;

export async function addTeacher(courseId: string, tag: string) {
  const userId = await makeUser(`qr-${tag}-t@e.com`);
  await prisma.courseInstructor.create({ data: { courseId, userId, role: "non-editing-teacher" } });
  return userId;
}

export function openOne(f: QrFixture, settings?: Record<string, unknown>, now: Date = T0, quickQuestions = [QUICK]) {
  return openQrSession(f.owner, { sectionId: f.sectionId, quickQuestions, settings }, prisma, now);
}

async function deviceFor(sessionId: string, dev: string, now: Date) {
  const { secret } = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
  const slot = qrSlot(now);
  const deviceHash = hashQrDevice(dev);
  const r = await enterQr({ sessionId, slot, sig: signQrCode(secret, sessionId, slot), deviceHash, userId: null }, prisma, now);
  if (r.kind !== "ticket") throw new Error("không có vé");
  return { deviceHash, ticket: r.ticket };
}

/** Quét rồi bắt đầu làm. */
export async function joinQr(sessionId: string, userId: string, dev: string, now: Date = T0) {
  const d = await deviceFor(sessionId, dev, now);
  const { attemptId } = await startQrAttempt(userId, sessionId, d, prisma, now);
  return { attemptId, ...d };
}

/** Quét, bắt đầu rồi nộp ngay, trả lời mọi câu soạn nhanh đúng (o1) hoặc sai (o2). */
export async function takeQr(sessionId: string, userId: string, dev: string, now: Date = T0, right = true) {
  const j = await joinQr(sessionId, userId, dev, now);
  const { questionIds } = await prisma.qrAttendanceAttempt.findUniqueOrThrow({ where: { id: j.attemptId } });
  const answers = Object.fromEntries((questionIds as string[]).map((id) => [id, { optionIds: [right ? "o1" : "o2"] }]));
  return submitQrAttempt(userId, sessionId, j.deviceHash, { answers }, prisma, later(1000, now));
}
