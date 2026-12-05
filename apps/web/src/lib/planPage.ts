import { LIMIT_LABELS } from "@/lib/planAdminUi";
import { formatPrice } from "@/lib/formatPrice";
import { formatDate } from "@/lib/datetime";

/** Hàm thuần dựng dữ liệu trang /me/goi (docs/tieu-chi/goi-tai-khoan.md). */

export type PlanPeriodKey = "month" | "year";

/** Khoá gói mặc định khi giảng viên không có thuê bao hiệu lực nào. */
export const FREE_PLAN_KEY = "free";

/**
 * Ngày dùng cuối của gói (dd/mm/yyyy giờ VN). `endsAt` là mốc loại trừ: hết lúc 00:00 ngày 01/03
 * thì ngày dùng cuối là 28/02, nên lấy `endsAt − 1 ms`. Hiện kèm "đến hết ngày …".
 */
export function lastDayText(endsAt: Date): string {
  return formatDate(new Date(endsAt.getTime() - 1));
}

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
  /** Giá luôn hiện (kể cả khi cổng thanh toán chưa mở); nút mua chỉ có khi cổng đã cấu hình. */
  priceLines: string[];
  /** Gói đang dùng (không phải dùng thử) xếp trên gói này: một dòng nhắc, vẫn cho mua. */
  widerNote: string | null;
  buttons: ComparisonButton[];
}

export const WIDER_PLAN_NOTE = "Gói hiện tại của thầy/cô đã rộng hơn gói này.";

export function periodText(period: PlanPeriodKey): string {
  return period === "year" ? "1 năm" : "1 tháng";
}

export function formatLimitValue(v: unknown): string {
  if (typeof v === "number") return v.toLocaleString("vi-VN");
  return "Không giới hạn";
}

export function buildComparisonRows(input: {
  plans: PagePlan[];
  /** Gói đứng tên; `null` (không thuê bao hiệu lực) ⇒ gói Miễn phí là gói đang dùng. */
  currentPlanKey: string | null;
  /** `sortOrder` của gói đứng tên, chỉ truyền khi gói đó KHÔNG phải dùng thử (để nhắc "đã rộng hơn"). */
  currentPaidSortOrder?: number | null;
  /** Khoá các gói mà người dùng đã mua (nguồn purchase) và còn hiệu lực hoặc sắp bắt đầu. */
  purchasedPlanKeys: ReadonlySet<string>;
  gatewayConfigured: boolean;
}): ComparisonRow[] {
  const { plans, purchasedPlanKeys, gatewayConfigured } = input;
  const currentKey = input.currentPlanKey ?? FREE_PLAN_KEY;
  const paidOrder = input.currentPaidSortOrder ?? null;
  return [...plans]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => {
      const renew = purchasedPlanKeys.has(p.key);
      const isCurrent = p.key === currentKey;
      const prices = [...p.prices].sort((a, b) => (a.period === b.period ? 0 : a.period === "month" ? -1 : 1));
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
        priceLines:
          prices.length > 0
            ? prices.map((pr) => `${formatPrice(pr.amountVnd, "VND")} / ${periodText(pr.period)}`)
            : p.key === FREE_PLAN_KEY
              ? ["Miễn phí"]
              : [],
        widerNote:
          !isCurrent && prices.length > 0 && paidOrder !== null && paidOrder > p.sortOrder ? WIDER_PLAN_NOTE : null,
        buttons: gatewayConfigured
          ? prices.map((pr) => ({
                priceId: pr.id,
                period: pr.period,
                label: `${renew ? "Gia hạn" : "Mua"} ${periodText(pr.period)}`,
                priceText: formatPrice(pr.amountVnd, "VND"),
              }))
          : [],
      };
    });
}

/** `lastDay`: ngày dùng thử cuối (`lastDayText`). */
export function trialNote(lastDay: string): string {
  return `Gói mua bây giờ sẽ bắt đầu khi hết dùng thử (dùng thử đến hết ngày ${lastDay}).`;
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
