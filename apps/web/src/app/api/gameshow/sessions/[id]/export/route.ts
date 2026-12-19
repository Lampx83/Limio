import { requireUserId } from "@/lib/session";
import { contentDisposition, examResultsFilename } from "@/lib/examResultsWorkbook";
import { loadGameResults } from "@/lib/gameshow/results";
import { buildGameResultsWorkbook } from "@/lib/gameshow/resultsWorkbook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Kết quả một phiên đã chơi (.xlsx). Chỉ người tạo phiên tải được, như trang kết quả. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "unauthorized" }, { status: 401 });

  const loaded = await loadGameResults(params.id);
  if (!loaded) return Response.json({ error: "not_found" }, { status: 404 });
  if (loaded.hostId !== userId) return Response.json({ error: "forbidden" }, { status: 403 });

  const { results } = loaded;
  const buf = await buildGameResultsWorkbook(results, new Date());
  // Ngày trong tên tệp là ngày chơi: nhiều phiên cùng tên thì phân biệt theo ngày đó.
  const name = examResultsFilename("Kết quả Gameshow", results.title, results.startedAt, "xlsx");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": contentDisposition(name),
      "Content-Length": String(buf.length),
      "Cache-Control": "no-store",
    },
  });
}
