import { getQrStudentState } from "@feedbackme/core-lms";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return qrStudentRoute(params.id, null, (userId, device) => getQrStudentState(userId, params.id, device));
}
