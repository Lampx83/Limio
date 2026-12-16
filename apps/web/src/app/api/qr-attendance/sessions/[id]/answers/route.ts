import { saveQrAnswer } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export async function PUT(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return qrStudentRoute(params.id, { scope: "qr_answer", perMinute: 120 }, async (userId, device) =>
    saveQrAnswer(userId, params.id, device.deviceHash, await readJson(req)),
  );
}
