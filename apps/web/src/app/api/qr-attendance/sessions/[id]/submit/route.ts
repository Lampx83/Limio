import { submitQrAttempt } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return qrStudentRoute(params.id, { scope: "qr_submit", perMinute: 20 }, async (userId, device) =>
    submitQrAttempt(userId, params.id, device.deviceHash, await readJson(req)),
  );
}
