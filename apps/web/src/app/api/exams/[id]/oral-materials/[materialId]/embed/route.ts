import { getOralExamTextAi } from "@/lib/oralExamEmbed";
import { NextResponse } from "next/server";
import { AiTutorError, embedMaterial } from "@feedbackme/core-feedback";
import { listOralMaterials } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { requireFeature } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";

export const runtime = "nodejs";

/**
 * A6.2 — GV bấm re-embed thủ công khi lần tự động (lúc upload) thất bại
 * (thiếu OpenAI key, hết trần token…). Khác `tryEmbedMaterial` (best-effort,
 * nuốt lỗi) — route này trả lỗi thật để GV biết chính xác vì sao.
 */
export async function POST(
  _req: Request,
  props: { params: Promise<{ id: string; materialId: string }> }
) {
  const params = await props.params;
  const userId = await requireFeature("ai_oral.access");
  if (!userId) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  try {
    // Tái dùng guard sẵn có (GV sở hữu course + exam kind=oral) thay vì viết
    // lại authz ở đây.
    await listOralMaterials(userId, params.id);
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }

  const material = await prisma.oralExamMaterial.findUnique({
    where: { id: params.materialId },
    select: { examId: true },
  });
  if (!material || material.examId !== params.id) {
    return NextResponse.json({ error: "material_not_found" }, { status: 404 });
  }

  let ai: Awaited<ReturnType<typeof getOralExamTextAi>>;
  try {
    ai = await getOralExamTextAi({ feature: "oral_exam.embed_material", userId, refType: "oral_material", refId: params.materialId });
  } catch (e) {
    if ((e as Error).message === "openai_not_configured") {
      return NextResponse.json({ error: "openai_not_configured" }, { status: 503 });
    }
    throw e;
  }

  try {
    const r = await embedMaterial(userId, params.materialId, ai.computeEmbed);
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof AiTutorError) {
      return NextResponse.json(
        { error: e.code, details: e.details },
        { status: e.code === "material_not_found" ? 404 : 400 },
      );
    }
    throw e;
  }
}
