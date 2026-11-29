/** Gói tài khoản (docs/tieu-chi/goi-tai-khoan.md). `FeatureValue` xuất qua auth/permissions. */
export * from "./config";
export {
  mergeValues,
  mergeEntitlements,
  validateEntitlements,
  PlanError,
  type PlanErrorCode,
} from "./entitlements";
export {
  getPlanSubjectKind,
  getActiveSubscriptions,
  getPlanEntitlementsForUser,
  getEffectivePlan,
  type PlanSubjectKind,
  type ActiveSubscription,
} from "./subscriptions";
export {
  updatePlan,
  upsertPlanPrice,
  assignSubscription,
  extendSubscription,
  cancelSubscription,
  listPlansForAdmin,
  listSubscriptions,
  listTrialOverages,
  type TrialOverage,
  type PlanPatch,
  type AssignSubscriptionInput,
} from "./admin";
export { grantTrialSubscriptions, type TrialGrantResult } from "./trial";
export { addVnMonths, coverageEnd, lastCoveredDayVn } from "./coverage";
export { sendPlanExpiryReminders, type SendPlanExpiryRemindersResult } from "./reminders";
export { applyPlanPurchase, planPurchaseStart } from "./purchase";
// `vnDayKey` của quota.ts là bản của courses/classScheduleCalc, đã xuất ở gốc package.
export {
  vnMonthRange,
  getPlanLimit,
  clampSessionCap,
  checkUsageQuota,
  assertUsageQuota,
  PlanLimitError,
  type UsageMetric,
  type SnapshotMetric,
  type QuotaSource,
  type QuotaResult,
  type QuotaSubject,
  type QuotaOptions,
  type PlanLimitDetails,
} from "./quota";
