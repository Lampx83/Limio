import { markRemainingAbsent } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function POST(req: Request, { params }: { params: { meetingId: string } }) {
  return qrRoute(async (userId) => markRemainingAbsent(userId, params.meetingId, await readJson(req)));
}
