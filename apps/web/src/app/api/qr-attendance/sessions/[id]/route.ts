import { getQrMonitor } from "@feedbackme/core-lms";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(_req: Request, { params }: { params: { id: string } }) {
  return qrRoute((userId) => getQrMonitor(userId, params.id));
}
