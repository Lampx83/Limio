import { saveQrAnswer } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function PUT(req: Request, { params }: { params: { id: string } }) {
  return qrStudentRoute(params.id, { scope: "qr_answer", perMinute: 120 }, async (userId, device) =>
    saveQrAnswer(userId, params.id, device.deviceHash, await readJson(req)),
  );
}
