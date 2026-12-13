/** CENTER.C2-QR — phần chỉ chạy ở máy chủ: cookie nhận máy, cookie vé vào, khung chung của các route. */
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { QR_TICKET_TTL_MS, hashQrDevice } from "@feedbackme/core-lms";
import { mapKnownError } from "./apiHelpers";
import { QR_DEVICE_COOKIE, qrRateSubject, qrTicketCookie } from "./qrAttendance";
import { allow } from "./rate-limit";
import { requireUserId } from "./session";

const DEVICE_MAX_AGE_SEC = 400 * 24 * 3600;

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export async function readQrDevice(
  sessionId: string,
): Promise<{ deviceId: string | null; deviceHash: string | null; ticket?: string }> {
  const jar = (await cookies());
  const deviceId = jar.get(QR_DEVICE_COOKIE)?.value || null;
  return {
    deviceId,
    deviceHash: deviceId ? hashQrDevice(deviceId) : null,
    ticket: jar.get(qrTicketCookie(sessionId))?.value,
  };
}

export const newQrDeviceId = () => randomBytes(32).toString("base64url");

export function setQrDeviceCookie(res: NextResponse, deviceId: string) {
  res.cookies.set(QR_DEVICE_COOKIE, deviceId, cookieOptions(DEVICE_MAX_AGE_SEC));
}

export function setQrTicketCookie(res: NextResponse, sessionId: string, ticket: string) {
  res.cookies.set(qrTicketCookie(sessionId), ticket, cookieOptions(QR_TICKET_TTL_MS / 1000));
}

class QrRateLimited extends Error {}

/** Route cần đăng nhập: chạy `run`, đổi lỗi nghiệp vụ thành mã HTTP. */
export async function qrRoute(run: (userId: string) => Promise<unknown>): Promise<NextResponse> {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json((await run(userId)) ?? { ok: true });
  } catch (err) {
    if (err instanceof QrRateLimited) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const mapped = mapKnownError(err);
    if (mapped) return mapped;
    throw err;
  }
}

/** Route ghi của sinh viên: thêm giới hạn tần suất theo người, và đưa mã nhận máy vào `run`. */
export function qrStudentRoute(
  sessionId: string,
  limit: { scope: string; perMinute: number } | null,
  run: (userId: string, device: { deviceHash: string; ticket?: string }) => Promise<unknown>,
): Promise<NextResponse> {
  return qrRoute(async (userId) => {
    const { deviceHash, ticket } = await readQrDevice(sessionId);
    if (limit && !(await allow(limit.scope, qrRateSubject(userId, deviceHash ?? ""), limit.perMinute, 60_000)).ok)
      throw new QrRateLimited();
    // Máy chưa có cookie nhận máy thì không khớp lượt nào và không có vé.
    return run(userId, { deviceHash: deviceHash ?? "", ticket });
  });
}
