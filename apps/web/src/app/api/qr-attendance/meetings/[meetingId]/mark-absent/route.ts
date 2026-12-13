import { markRemainingAbsent } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export async function POST(req: Request, props: { params: Promise<{ meetingId: string }> }) {
  const params = await props.params;
  return qrRoute(async (userId) => markRemainingAbsent(userId, params.meetingId, await readJson(req)));
}
