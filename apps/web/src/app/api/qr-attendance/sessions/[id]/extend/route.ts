import { extendQrIntake } from "@feedbackme/core-lms";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(_req: Request, { params }: { params: { id: string } }) {
  return qrRoute((userId) => extendQrIntake(userId, params.id));
}
