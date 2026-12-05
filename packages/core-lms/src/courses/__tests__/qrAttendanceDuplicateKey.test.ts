/**
 * CENTER.C2-QR — thua cuộc đua ghi trùng khoá vẫn phải ra kết quả tử tế khi lỗi Prisma không còn đúng lớp
 * (`instanceof` không tin được qua ranh giới bundle của Next, xem learning/events.ts): chỉ dựa vào `code`.
 */
import { describe, expect, it } from "vitest";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { enterQr, startQrAttempt } from "../qrAttendance/attempts";
import { hashQrDevice, qrSlot, signQrCode } from "../qrAttendance/code";
import { openQrSession } from "../qrAttendance/sessions";
import { QUICK, T0, openOne, setupQr } from "./qrFixture";

/** `db` mà giao dịch của mình thua: `winner` ghi trước, rồi mình nhận lỗi P2002 là một Error thường. */
function losingRace(winner: () => Promise<unknown>): PrismaClient {
  return new Proxy(prisma, {
    get(target, prop) {
      if (prop === "$transaction")
        return async () => {
          await winner();
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        };
      const value = Reflect.get(target, prop) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

describe("ghi trùng khoá", () => {
  it("bấm 'Bắt đầu' thua cuộc đua thì nhận đúng lượt đã tạo", async () => {
    const f = await setupQr("dup-start");
    const { sessionId } = await openOne(f);
    const { secret } = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    const deviceHash = hashQrDevice("may-an");
    const slot = qrSlot(T0);
    const r = await enterQr({ sessionId, slot, sig: signQrCode(secret, sessionId, slot), deviceHash, userId: null }, prisma, T0);
    if (r.kind !== "ticket") throw new Error("không có vé");
    const device = { deviceHash, ticket: r.ticket };

    let winner = "";
    const db = losingRace(async () => {
      winner = (await startQrAttempt(f.an, sessionId, device, prisma, T0)).attemptId;
    });

    await expect(startQrAttempt(f.an, sessionId, device, db, T0)).resolves.toEqual({ attemptId: expect.any(String) });
    expect(await prisma.qrAttendanceAttempt.findMany({ where: { sessionId }, select: { id: true } })).toEqual([{ id: winner }]);
  });

  it("mở phiên thua cuộc đua thì báo session_running", async () => {
    const f = await setupQr("dup-open");
    const db = losingRace(async () => {});
    await expect(openQrSession(f.owner, { sectionId: f.sectionId, quickQuestions: [QUICK] }, db, T0)).rejects.toMatchObject({ code: "session_running" });
  });
});
