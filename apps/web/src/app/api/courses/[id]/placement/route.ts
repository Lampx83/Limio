import { NextResponse } from "next/server";
import { z } from "zod";
import { grantPlacementRetake, removePlacement, savePlacement } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";

export const runtime = "nodejs";

async function guard(fn: (userId: string) => Promise<void>) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    await fn(userId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
type Props = { params: Promise<{ id: string }> };

/** Đặt đề kiểm tra đầu vào, mức điểm và chương theo mức. Người sửa được khoá. */
export async function PUT(req: Request, props: Props) {
  const { id } = await props.params;
  const body = await readJson(req);
  return guard((u) => savePlacement(u, id, body));
}

/** Gỡ bài kiểm tra đầu vào khỏi khoá; đề và các lượt đã làm vẫn còn. */
export async function DELETE(_req: Request, props: Props) {
  const { id } = await props.params;
  return guard((u) => removePlacement(u, id));
}

/** Cho một sinh viên làm lại đúng một lượt: { userId }. Người dạy lớp của sinh viên đó. */
export async function POST(req: Request, props: Props) {
  const { id } = await props.params;
  const parsed = z.object({ userId: z.string().uuid() }).safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "validation_failed" }, { status: 400 });
  return guard((u) => grantPlacementRetake(u, id, parsed.data.userId));
}
