import {
  getPlanSubjectKind,
  plansEnabled,
  resolveFeature,
} from "@feedbackme/core-lms";
import { setPlanTokenAllowanceResolver } from "@feedbackme/core-feedback";
import { TECH_CEILINGS } from "@feedbackme/shared-types";

const KEY = "ai.tokens.monthly_override";

/** Trần token AI hằng tháng theo gói; null ⇒ để logic SiteSetting cũ quyết định. */
export async function planTokenAllowance(userId: string): Promise<number | null> {
  if (!plansEnabled()) return null;
  if ((await getPlanSubjectKind(userId)) !== "teaching") return null;
  const v = await resolveFeature(userId, KEY);
  if (typeof v !== "number") return null;
  return Math.min(v, TECH_CEILINGS[KEY] ?? v);
}

let registered = false;

/** Idempotent: gọi nhiều lần chỉ đăng ký một lần. */
export function registerPlanTokenAllowance(): void {
  if (registered) return;
  registered = true;
  setPlanTokenAllowanceResolver(planTokenAllowance);
}
