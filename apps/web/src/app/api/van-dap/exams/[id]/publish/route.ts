import { NextResponse } from "next/server";
import { publishVanDapExam } from "@feedbackme/core-lms";
import { withVanDap } from "@/lib/vanDapApi";

export const runtime = "nodejs";

export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    await publishVanDapExam(userId, params.id);
    return NextResponse.json({ ok: true });
  });
}
