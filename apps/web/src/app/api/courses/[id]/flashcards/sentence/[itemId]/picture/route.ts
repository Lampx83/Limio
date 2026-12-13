import { NextResponse } from "next/server";
import { getOwnSentence } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { storageFor } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** Hình vẽ từ «câu của tôi». Tra theo người đăng nhập, không nhận khoá kho từ trình duyệt: người khác không lấy được. */
export async function GET(_req: Request, props: { params: Promise<{ id: string; itemId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const own = await getOwnSentence(userId, params.id, params.itemId);
  const key = own?.pictureKey;
  const storage = key ? storageFor({ layer: "private", key }) : null;
  if (!key || !storage || !(await storage.exists(key))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const bytes = await storage.get(key);
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream", "cache-control": "private, max-age=3600" },
  });
}
