import { NextResponse } from "next/server";
import { deleteVanDapItem, updateVanDapItem } from "@feedbackme/core-lms";
import { readJson } from "@/lib/apiHelpers";
import { withVanDap } from "@/lib/vanDapApi";

export const runtime = "nodejs";

export async function PATCH(req: Request, props: { params: Promise<{ id: string; itemId: string }> }) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    const body = (await readJson(req)) as Record<string, unknown> | null;
    await updateVanDapItem(userId, params.id, params.itemId, (body ?? {}) as never);
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string; itemId: string }> }) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    await deleteVanDapItem(userId, params.id, params.itemId);
    return NextResponse.json({ ok: true });
  });
}
