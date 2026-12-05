import { QrAttendanceError, rescanQr } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: { id: string } }) {
  return qrStudentRoute(params.id, { scope: "qr_rescan", perMinute: 30 }, async (userId, device) => {
    const body = (await readJson(req)) as { slot?: unknown; sig?: unknown } | null;
    if (!Number.isSafeInteger(body?.slot) || typeof body?.sig !== "string") throw new QrAttendanceError("validation_failed");
    return rescanQr(userId, params.id, device.deviceHash, { slot: body.slot as number, sig: body.sig });
  });
}
