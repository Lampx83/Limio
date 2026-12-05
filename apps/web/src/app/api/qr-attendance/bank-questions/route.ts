import { listQrBankQuestions } from "@feedbackme/core-lms";
import { qrRoute } from "@/lib/qrAttendanceCookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  return qrRoute((userId) =>
    listQrBankQuestions(userId, query.get("sectionId") ?? "", query.get("bankId") ?? "", query.get("q") ?? undefined),
  );
}
