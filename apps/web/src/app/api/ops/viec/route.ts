import { NextResponse } from "next/server";
import { claimJob, failJob, finishJob } from "@/lib/courseFactory/jobs";
import { readJson } from "@/lib/apiHelpers";

export const dynamic = "force-dynamic";

/**
 * POST — máy sinh học liệu nhận việc và báo kết quả. Cần `Authorization: Bearer $CRON_SECRET`.
 *   {"action":"nhan","worker":"ten-may","items":["pictures"]}  → {"job": {...} | null}
 *   {"action":"xong","worker":"ten-may","id":"..."}
 *   {"action":"loi","worker":"ten-may","id":"...","error":"vì sao"}   (việc tự được xếp lại)
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = (await readJson(req)) as Record<string, unknown> | null;
  const worker = typeof body?.worker === "string" ? body.worker.slice(0, 80) : "";
  const id = typeof body?.id === "string" ? body.id : "";
  if (!worker) return NextResponse.json({ error: "worker" }, { status: 400 });

  if (body?.action === "nhan" && Array.isArray(body.items)) {
    return NextResponse.json({ job: await claimJob(worker, body.items.filter((i): i is string => typeof i === "string")) });
  }
  if (body?.action === "xong" && id) {
    return (await finishJob(id, worker)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_yours" }, { status: 409 });
  }
  if (body?.action === "loi" && id) {
    const reason = typeof body.error === "string" && body.error.trim() ? body.error : "không rõ lỗi";
    return (await failJob(id, worker, reason)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_yours" }, { status: 409 });
  }
  return NextResponse.json({ error: "action" }, { status: 400 });
}
