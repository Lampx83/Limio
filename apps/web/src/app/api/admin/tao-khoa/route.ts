import { NextResponse } from "next/server";
import { extractMaterialText, isAdmin } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { createProduction } from "@/lib/courseFactory/production";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MIME: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
};

/** POST multipart `title`, `brief`, `file` (không bắt buộc) — bước 1: tạo khoá nháp. Chỉ quản trị. */
export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isAdmin(userId))) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const title = String(form?.get("title") ?? "").trim();
  const brief = String(form?.get("brief") ?? "").trim();
  if (!title || title.length > 200) return NextResponse.json({ error: "title" }, { status: 400 });
  if (!brief || brief.length > 5000) return NextResponse.json({ error: "brief" }, { status: 400 });

  let sourceName: string | undefined;
  let sourceText: string | undefined;
  const file = form?.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return NextResponse.json({ error: "file_too_large" }, { status: 413 });
    const mime = MIME[file.name.split(".").pop()?.toLowerCase() ?? ""];
    if (!mime) return NextResponse.json({ error: "unsupported_file_type" }, { status: 415 });
    const text = await extractMaterialText(Buffer.from(await file.arrayBuffer()), mime);
    // PDF chụp ảnh hoặc tệp hỏng: nói rõ, không tạo khoá thiếu tài liệu mà người tạo tưởng đã có.
    if (!text) return NextResponse.json({ error: "no_text_in_file" }, { status: 422 });
    sourceName = file.name.slice(0, 200);
    sourceText = text.slice(0, 500_000);
  }
  return NextResponse.json(await createProduction(userId, { title, brief, sourceName, sourceText }));
}
