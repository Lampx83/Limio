import { submitQrAttempt } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: { id: string } }) {
  return qrStudentRoute(params.id, { scope: "qr_submit", perMinute: 20 }, async (userId, device) =>
    submitQrAttempt(userId, params.id, device.deviceHash, await readJson(req)),
  );
}
