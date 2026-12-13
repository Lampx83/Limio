import { NextResponse } from "next/server";
import { removeVanDapMaterial } from "@feedbackme/core-lms";
import { withVanDap } from "@/lib/vanDapApi";
import { storageFor } from "@/lib/storage";
import { vanDapMaterialKeyFromFilename } from "@/lib/storage-keys";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  props: { params: Promise<{ id: string; materialId: string }> }
) {
  const params = await props.params;
  return withVanDap(async (userId) => {
    const { s3Key } = await removeVanDapMaterial(userId, params.id, params.materialId);
    const key = s3Key ? vanDapMaterialKeyFromFilename(s3Key) : null;
    if (key) await storageFor(key).delete(key.key).catch(() => undefined);
    return NextResponse.json({ ok: true });
  });
}
