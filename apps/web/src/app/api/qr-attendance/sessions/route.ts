import { openQrSession } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";

export function POST(req: Request) {
  return qrRoute(async (userId) => openQrSession(userId, await readJson(req)));
}
