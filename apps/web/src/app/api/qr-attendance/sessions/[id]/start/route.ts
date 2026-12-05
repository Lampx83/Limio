import { startQrAttempt } from "@feedbackme/core-lms";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function POST(_req: Request, { params }: { params: { id: string } }) {
  return qrStudentRoute(params.id, { scope: "qr_start", perMinute: 10 }, (userId, device) =>
    startQrAttempt(userId, params.id, device),
  );
}
