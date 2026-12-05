/**
 * Mã quay vòng và vé vào: chữ ký HMAC theo khoá riêng của phiên, không lưu DB. Hàm thuần — mọi thời điểm truyền vào.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { QR_CODE_GRACE_MS, QR_CYCLE_SEC, QR_TICKET_TTL_MS } from "./constants";

const CYCLE_MS = QR_CYCLE_SEC * 1000;

const hmac = (secret: string, message: string) => createHmac("sha256", secret).update(message).digest("base64url");

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function qrSlot(now: Date): number {
  return Math.floor(now.getTime() / CYCLE_MS);
}

export function qrSlotRemainingMs(now: Date): number {
  return CYCLE_MS - (now.getTime() % CYCLE_MS);
}

export function signQrCode(secret: string, sessionId: string, slot: number): string {
  return hmac(secret, `code:${sessionId}:${slot}`).slice(0, 16);
}

/** Nhận mã của chu kỳ hiện tại, hoặc chu kỳ ngay trước trong vài giây đầu. */
export function verifyQrCode(secret: string, sessionId: string, code: { slot: number; sig: string }, now: Date): boolean {
  const current = qrSlot(now);
  const fresh = code.slot === current || (code.slot === current - 1 && now.getTime() - current * CYCLE_MS < QR_CODE_GRACE_MS);
  return fresh && sameText(code.sig, signQrCode(secret, sessionId, code.slot));
}

const ticketSig = (secret: string, sessionId: string, deviceHash: string, slot: number, expMs: number) =>
  hmac(secret, `ticket:${sessionId}:${deviceHash}:${slot}:${expMs}`);

/** Vé "slot.expMs.sig": chứng tỏ máy này đã quét mã của chu kỳ `slot`. */
export function signQrTicket(secret: string, sessionId: string, deviceHash: string, slot: number, now: Date): string {
  const expMs = now.getTime() + QR_TICKET_TTL_MS;
  return `${slot}.${expMs}.${ticketSig(secret, sessionId, deviceHash, slot, expMs)}`;
}

export function readQrTicket(
  secret: string,
  sessionId: string,
  deviceHash: string,
  ticket: string | undefined,
  now: Date,
): { slot: number } | null {
  const m = /^(\d+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(ticket ?? "");
  if (!m) return null;
  const slot = Number(m[1]);
  const expMs = Number(m[2]);
  if (!sameText(m[3]!, ticketSig(secret, sessionId, deviceHash, slot, expMs))) return null;
  return now.getTime() <= expMs ? { slot } : null;
}

export function hashQrDevice(deviceId: string): string {
  return createHash("sha256").update(deviceId).digest("hex");
}
