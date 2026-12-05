/**
 * CENTER.C2-QR — Q18: dữ liệu điểm danh QR là dữ liệu cá nhân (lượt làm, lần bị chặn vì dùng chung máy):
 * phải có trong bản xuất và bị xoá khi xoá tài khoản. `deleteUser` chỉ ẩn danh hoá nên cascade không chạy.
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { deleteUser } from "../deleteUser";
import { exportProfile } from "../profile";
import { hashQrDevice } from "../../courses/qrAttendance/code";
import { makeUser } from "../../courses/__tests__/meetingFixture";
import { T0, joinQr, openOne, setupQr, takeQr } from "../../courses/__tests__/qrFixture";

async function fixture(tag: string) {
  const f = await setupQr(tag);
  const { sessionId } = await openOne(f);
  await takeQr(sessionId, f.an, `may-${tag}-an`);
  await joinQr(sessionId, f.chi, `may-${tag}-chi`);
  // Bình thử dùng máy của An (An là chủ máy); An thử dùng máy của Chi (An bị chặn).
  await expect(joinQr(sessionId, f.binh, `may-${tag}-an`)).rejects.toMatchObject({ code: "device_taken" });
  await prisma.qrAttendanceDeviceBlock.create({ data: { sessionId, userId: f.an, ownerUserId: f.chi, deviceHash: hashQrDevice(`may-${tag}-chi`) } });
  return { ...f, sessionId, anHash: hashQrDevice(`may-${tag}-an`), chiHash: hashQrDevice(`may-${tag}-chi`) };
}

describe("dữ liệu cá nhân của điểm danh QR", () => {
  it("Q18: bản xuất có lượt làm và lần bị chặn của mình, không có mã máy, không có của người khác", async () => {
    const f = await fixture("pd-exp");
    const out = await exportProfile(f.an);
    const meeting = { startsAt: T0, seq: null, section: { name: "Lớp A", course: { slug: "qr-pd-exp", title: "t pd-exp" } } };
    expect(out.qrAttendanceAttempts).toEqual([{ startedAt: T0, submittedAt: expect.any(Date), correctCount: 1, passed: true, meeting }]);
    expect(out.qrAttendanceDeviceBlocks).toEqual([{ createdAt: expect.any(Date), meeting }]);
    expect(out.studentAttendances).toEqual([expect.objectContaining({ status: "present", method: "qr" })]);
    const json = JSON.stringify(out);
    for (const hidden of [f.anHash, f.chiHash, f.chi, f.binh, "deviceHash"]) expect(json).not.toContain(hidden);
  });

  it("Q18: xoá người dùng xoá lượt, máy và lần bị chặn, kể cả khi là chủ máy", async () => {
    const f = await fixture("pd-del");
    const admin = await makeUser("pd-del-admin@e.com", ["admin"]);
    await deleteUser(admin, f.an);
    expect(await prisma.qrAttendanceAttempt.count({ where: { userId: f.an } })).toBe(0);
    expect(await prisma.qrAttendanceDevice.count({ where: { userId: f.an } })).toBe(0);
    expect(await prisma.qrAttendanceDeviceBlock.count({ where: { OR: [{ userId: f.an }, { ownerUserId: f.an }] } })).toBe(0);
    expect(await prisma.qrAttendanceAttempt.count({ where: { userId: f.chi } })).toBe(1);
    expect(await prisma.qrAttendanceDevice.count({ where: { userId: f.chi } })).toBe(1);
    // Trạng thái điểm danh giữ lại ở dạng ẩn danh.
    expect(await prisma.studentAttendance.count({ where: { userId: f.an, status: "present" } })).toBe(1);
  });
});
