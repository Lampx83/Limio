import { prepareQrSession } from "@feedbackme/core-lms";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const sectionId = new URL(req.url).searchParams.get("sectionId") ?? "";
  return qrRoute((userId) => prepareQrSession(userId, sectionId));
}
