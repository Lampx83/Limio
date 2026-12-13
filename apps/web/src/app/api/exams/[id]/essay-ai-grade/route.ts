import { NextResponse } from "next/server";
import {
  fitTargetsToBudget,
  getExamAiGradeBatch,
  planExamAiGradeBatch,
  startExamAiGradeBatch,
  type EssayAiGradeMode,
} from "@feedbackme/core-lms";
import { getTokenBudget } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { mapExamAiGradeError } from "@/lib/examAiGradeBatchApi";
import { dispatchExamAiGradeBatch } from "@/lib/queue/examAiGradeBatchJob";

export const runtime = "nodejs";

function parseMode(v: unknown): EssayAiGradeMode {
  return v === "stale" || v === "all" ? v : "new";
}

/**
 * Chấm câu tự luận trong đề thi bằng AI hàng loạt (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md).
 *
 * GET  → lô hiện tại + kế hoạch (số bài sẽ chạy, ước lượng token, số dư ví, số đếm theo trạng thái) cho hộp xác nhận.
 *        Chỉ đọc. `?mode=new|stale|all`, `?questionId=…`.
 * POST → tạo lô và xếp hàng chạy. Chỉ chạy phần vừa số dư ví, không chạy rồi dừng giữa chừng. Chỉ LƯU ĐỀ XUẤT.
 */
export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const mode = parseMode(sp.get("mode"));
  const questionId = sp.get("questionId") || null;
  try {
    const [batch, plan, budget] = await Promise.all([
      getExamAiGradeBatch(userId, params.id),
      planExamAiGradeBatch(userId, params.id, { mode, questionId }),
      getTokenBudget(userId),
    ]);
    const { fit, overflow } = fitTargetsToBudget(plan.targets, budget.total);
    const excluded: Record<string, number> = {};
    for (const x of plan.excluded) excluded[x.reason] = (excluded[x.reason] ?? 0) + 1;
    return NextResponse.json({
      batch,
      plan: {
        pending: plan.targets.length,
        estimatedTokens: plan.estimatedTokens,
        budgetTokens: budget.total,
        runnable: fit.length,
        overflow,
        excluded,
        summary: plan.summary,
        missingRubricQuestions: plan.missingRubricQuestions,
      },
    });
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = ((await readJson(req)) ?? {}) as { mode?: unknown; questionId?: unknown };
  const mode = parseMode(body.mode);
  const questionId = typeof body.questionId === "string" && body.questionId ? body.questionId : null;
  try {
    const plan = await planExamAiGradeBatch(userId, params.id, { mode, questionId });
    const budget = await getTokenBudget(userId);
    const { fit, overflow } = fitTargetsToBudget(plan.targets, budget.total);
    if (plan.targets.length > 0 && fit.length === 0) {
      return NextResponse.json(
        { error: "no_token_budget", details: { budgetTokens: budget.total, neededTokens: plan.targets[0]!.estimatedTokens } },
        { status: 429 },
      );
    }
    const { batchId, total } = await startExamAiGradeBatch(userId, params.id, { mode, questionId, limit: fit.length });
    const dispatched = await dispatchExamAiGradeBatch({ batchId });
    return NextResponse.json({ batchId, total, overflow, mode: dispatched });
  } catch (e) {
    const m = mapExamAiGradeError(e);
    if (m) return m;
    throw e;
  }
}
