import { LIMIT_LABELS } from "@/lib/planAdminUi";
import { formatPrice } from "@/lib/formatPrice";

/** Hàm thuần dựng dữ liệu trang /me/goi (docs/tieu-chi/goi-tai-khoan.md). */

export type PlanPeriodKey = "month" | "year";

export interface PagePlan {
  key: string;
  name: string;
  sortOrder: number;
  entitlements: Record<string, unknown>;
  prices: Array<{ id: string; period: PlanPeriodKey; amountVnd: number }>;
}

/** Các hạn mức hiện ở bảng so sánh, theo thứ tự. */
export const COMPARISON_LIMIT_KEYS = [
  "activity.max_responses",
  "gameshow.max_participants",
  "exam.session.max_candidates",
  "ai_oral.monthly_attempts",
  "ai.tokens.monthly_override",
  "storage.mb",
] as const;

export interface ComparisonLimit {
  key: string;
  label: string;
  value: string;
}

export interface ComparisonButton {
  priceId: string;
  period: PlanPeriodKey;
  label: string;
  priceText: string;
}

export interface ComparisonRow {
  key: string;
  name: string;
  isCurrent: boolean;
  /** "Đang dùng" khi là gói đứng tên, ngược lại null (chữ thường, không phải nhãn bo tròn). */
  currentLabel: string | null;
  limits: ComparisonLimit[];
  buttons: ComparisonButton[];
}

export function periodText(period: PlanPeriodKey): string {
  return period === "year" ? "1 năm" : "1 tháng";
}

export function formatLimitValue(v: unknown): string {
  if (typeof v === "number") return v.toLocaleString("vi-VN");
  return "Không giới hạn";
}

export function buildComparisonRows(input: {
  plans: PagePlan[];
  currentPlanKey: string | null;
  /** Khoá các gói mà người dùng đã mua (nguồn purchase) và còn hiệu lực hoặc sắp bắt đầu. */
  purchasedPlanKeys: ReadonlySet<string>;
  gatewayConfigured: boolean;
}): ComparisonRow[] {
  const { plans, currentPlanKey, purchasedPlanKeys, gatewayConfigured } = input;
  return [...plans]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => {
      const renew = purchasedPlanKeys.has(p.key);
      const isCurrent = p.key === currentPlanKey;
      return {
        key: p.key,
        name: p.name,
        isCurrent,
        currentLabel: isCurrent ? "Đang dùng" : null,
        limits: COMPARISON_LIMIT_KEYS.map((k) => ({
          key: k,
          label: LIMIT_LABELS[k] ?? k,
          value: formatLimitValue(p.entitlements[k]),
        })),
        buttons: gatewayConfigured
          ? [...p.prices]
              .sort((a, b) => (a.period === b.period ? 0 : a.period === "month" ? -1 : 1))
              .map((pr) => ({
                priceId: pr.id,
                period: pr.period,
                label: `${renew ? "Gia hạn" : "Mua"} ${periodText(pr.period)}`,
                priceText: formatPrice(pr.amountVnd, "VND"),
              }))
          : [],
      };
    });
}

export function trialNote(dateText: string): string {
  return `Gói mua bây giờ sẽ bắt đầu khi hết dùng thử (${dateText}).`;
}

export function sourceText(source: "individual" | "organization", orgName?: string | null): string {
  return source === "organization" ? `Gói do ${orgName ?? "tổ chức"} cung cấp` : "Gói cá nhân";
}

export function meterText(used: number, limit: number | null): string {
  const u = used.toLocaleString("vi-VN");
  return limit === null ? `${u} / Không giới hạn` : `${u} / ${limit.toLocaleString("vi-VN")}`;
}

export function meterPercent(used: number, limit: number | null): number {
  if (limit === null || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

export const CHECKOUT_ERROR_TEXT: Record<string, string> = {
  plans_disabled: "Tính năng gói chưa bật. Thầy/cô liên hệ Limio để nâng cấp.",
  plan_not_purchasable: "Gói này hiện chưa mua được. Thầy/cô vui lòng thử lại sau.",
  plan_price_not_found: "Mức giá này không còn. Thầy/cô tải lại trang rồi chọn lại.",
  sepay_pg_not_configured: "Thanh toán trực tuyến chưa mở. Thầy/cô liên hệ Limio để nâng cấp.",
};
export const CHECKOUT_ERROR_FALLBACK = "Không tạo được thanh toán. Thầy/cô vui lòng thử lại.";
