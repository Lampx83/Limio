import { NextResponse } from "next/server";
import { shortFileKey, shortFileType } from "@/lib/shorts";
import { resolveKey, streamStorageWithRange, streamWithRange } from "@/lib/storage-serve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Video và ảnh bìa của /shorts: công khai, tua được (Range). Tên tệp đổi mỗi bản mới nên cho trình duyệt lưu lâu. */
export async function GET(req: Request, props: { params: Promise<{ file: string }> }) {
  const params = await props.params;
  const type = shortFileType(params.file);
  const key = shortFileKey(params.file);
  const file = type ? await resolveKey(key) : null;
  if (!type || !file) return new NextResponse("not_found", { status: 404 });
  const res = file.absPath ? await streamWithRange(file.absPath, type, req) : await streamStorageWithRange(key, type, req);
  if (res) return res;
  const body = await file.get();
  return new NextResponse(new Uint8Array(body), {
    headers: { "content-type": type, "content-length": String(body.length), "cache-control": "public, max-age=604800" },
  });
}
