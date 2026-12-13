import { NextResponse } from "next/server";
import { deleteVanDapScenario, updateVanDapScenario } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { withVanDap } from "@/lib/vanDapApi";

export const runtime = "nodejs";

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string; scenarioId: string }> }
) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    const body = (await readJson(req)) as Record<string, unknown> | null;
    await updateVanDapScenario(userId, params.id, params.scenarioId, (body ?? {}) as never);
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
  _req: Request,
  props: { params: Promise<{ id: string; scenarioId: string }> }
) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    await deleteVanDapScenario(userId, params.id, params.scenarioId);
    return NextResponse.json({ ok: true });
  });
}
