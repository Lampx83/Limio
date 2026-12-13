import { NextResponse } from "next/server";
import { QrAttendanceError, enterQr, hashQrDevice } from "@feedbackme/core-lms";
import { qrRateSubject } from "@/lib/qrAttendance";
import { newQrDeviceId, readQrDevice, setQrDeviceCookie, setQrTicketCookie } from "@/lib/qrAttendanceCookies";
import { allow } from "@/lib/rate-limit";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Đích của mã QR: kiểm mã đang chiếu, gắn máy, cấp vé vào rồi chuyển tới trang điểm danh. Chưa cần đăng nhập. */
export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  const sessionId = query.get("s") ?? "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) return NextResponse.json({ error: "validation_failed" }, { status: 400 });

  const deviceId = (await readQrDevice(sessionId)).deviceId ?? newQrDeviceId();
  const deviceHash = hashQrDevice(deviceId);
  const userId = await requireUserId();
  const page = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/diem-danh/${sessionId}`;
  // Location tương đối: sau reverse proxy, địa chỉ của request là địa chỉ nội bộ.
  const redirect = (error?: string) => {
    const res = new NextResponse(null, {
      status: 303,
      headers: { location: error ? `${page}?loi=${error}` : page, "cache-control": "no-store" },
    });
    setQrDeviceCookie(res, deviceId);
    return res;
  };

  if (!(await allow("qr_enter", qrRateSubject(userId, deviceHash), 30, 60_000)).ok) return redirect("thu_lai");
  try {
    const result = await enterQr({
      sessionId,
      slot: Number(query.get("t") ?? NaN),
      sig: query.get("k") ?? "",
      deviceHash,
      userId,
    });
    const res = redirect();
    if (result.kind === "ticket") setQrTicketCookie(res, sessionId, result.ticket);
    return res;
  } catch (err) {
    if (err instanceof QrAttendanceError) return redirect(err.code);
    throw err;
  }
}
