/**
 * CENTER.C2-QR — mã quay vòng, vé vào và băm mã máy (hàm thuần).
 */
import { describe, expect, it } from "vitest";
import { hashQrDevice, qrSlot, qrSlotRemainingMs, readQrTicket, signQrCode, signQrTicket, verifyQrCode } from "../qrAttendance/code";

const T0 = new Date("2026-12-07T01:00:00.000Z"); // đúng đầu một chu kỳ
const at = (ms: number) => new Date(T0.getTime() + ms);

describe("mã quay vòng", () => {
  it("Q4: mã hiện tại hợp lệ; mã chu kỳ trước chỉ trong 5 giây đầu", () => {
    const slot = qrSlot(T0);
    const sig = signQrCode("k", "s1", slot);
    expect(sig).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(verifyQrCode("k", "s1", { slot, sig }, at(19_999))).toBe(true);
    expect(verifyQrCode("k", "s1", { slot, sig }, at(24_999))).toBe(true);
    expect(verifyQrCode("k", "s1", { slot, sig }, at(25_000))).toBe(false);
    expect(verifyQrCode("k", "s1", { slot, sig }, at(-1))).toBe(false); // mã tương lai
    expect(verifyQrCode("k", "s2", { slot, sig }, T0)).toBe(false);
    expect(verifyQrCode("khac", "s1", { slot, sig }, T0)).toBe(false);
    expect(verifyQrCode("k", "s1", { slot, sig: "" }, T0)).toBe(false);
  });

  it("còn lại bao lâu thì đổi mã", () => {
    expect(qrSlotRemainingMs(T0)).toBe(20_000);
    expect(qrSlotRemainingMs(at(19_999))).toBe(1);
    expect(qrSlot(at(20_000))).toBe(qrSlot(T0) + 1);
  });
});

describe("vé vào", () => {
  it("vé sống 180 giây và gắn với máy", () => {
    const t = signQrTicket("k", "s1", "dev", 7, T0);
    expect(readQrTicket("k", "s1", "dev", t, at(180_000))).toEqual({ slot: 7 });
    expect(readQrTicket("k", "s1", "dev", t, at(180_001))).toBeNull();
    expect(readQrTicket("k", "s1", "other", t, T0)).toBeNull();
    expect(readQrTicket("k", "s2", "dev", t, T0)).toBeNull();
    expect(readQrTicket("k", "s1", "dev", t.replace(/^7\./, "9."), T0)).toBeNull();
    expect(readQrTicket("k", "s1", "dev", undefined, T0)).toBeNull();
    expect(readQrTicket("k", "s1", "dev", "rác", T0)).toBeNull();
  });
});

describe("mã máy", () => {
  it("chỉ lưu bản băm", () => {
    expect(hashQrDevice("may-1")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashQrDevice("may-1")).toBe(hashQrDevice("may-1"));
    expect(hashQrDevice("may-1")).not.toBe(hashQrDevice("may-2"));
  });
});
