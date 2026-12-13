import { startQrAttempt } from "@feedbackme/core-lms";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return qrStudentRoute(params.id, { scope: "qr_start", perMinute: 10 }, (userId, device) =>
    startQrAttempt(userId, params.id, device),
  );
}
