import { getTokenBudget, RESERVE_TOKENS_PER_TURN } from "@feedbackme/core-feedback";
import { setOralOwnerTokenBudgetCheck } from "@feedbackme/core-lms";

/**
 * Chủ chi phí đề vấn đáp còn token cho ít nhất một lượt dự trữ không (cùng ngưỡng với
 * `assertHasTokenBudget`). Token của lượt vấn đáp trừ vào ví người này (goi-tai-khoan.md §5.3).
 */
export async function oralOwnerHasTokenBudget(userId: string): Promise<boolean> {
  const budget = await getTokenBudget(userId);
  return budget.total >= RESERVE_TOKENS_PER_TURN;
}

let registered = false;

/** Idempotent: gọi nhiều lần chỉ đăng ký một lần. */
export function registerOralOwnerTokenBudget(): void {
  if (registered) return;
  registered = true;
  setOralOwnerTokenBudgetCheck(oralOwnerHasTokenBudget);
}
