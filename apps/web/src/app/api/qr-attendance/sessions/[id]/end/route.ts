import { endQrSession } from "@feedbackme/core-lms";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return qrRoute((userId) => endQrSession(userId, params.id));
}
