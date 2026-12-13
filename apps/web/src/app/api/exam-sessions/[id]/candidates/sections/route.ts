import { listSessionSections } from "@feedbackme/core-lms";
import { withUser } from "../_shared";

export const runtime = "nodejs";

/** GET /api/exam-sessions/[id]/candidates/sections — các lớp của khoá chứa đề thi. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return withUser((userId) => listSessionSections(userId, params.id));
}
