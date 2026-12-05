import { getQrStudentState } from "@feedbackme/core-lms";
import { qrStudentRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(_req: Request, { params }: { params: { id: string } }) {
  return qrStudentRoute(params.id, null, (userId, device) => getQrStudentState(userId, params.id, device));
}
