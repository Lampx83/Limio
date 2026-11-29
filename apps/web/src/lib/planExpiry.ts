/** Thanh báo gói sắp hết hạn: hàm thuần về số ngày còn lại theo lịch giờ VN. */

const DAY_MS = 24 * 3600_000;
const VN_OFFSET_MS = 7 * 3600_000;
export const EXPIRY_BANNER_DAYS = 30;

/** Số ngày lịch giờ VN từ ngày của `now` tới ngày của `end` (còn thời gian trong ngày cuối thì ít nhất 1). */
export function daysLeftVn(end: Date, now: Date): number {
  if (end.getTime() <= now.getTime()) return 0;
  const dayOf = (d: Date) => Math.floor((d.getTime() + VN_OFFSET_MS) / DAY_MS);
  return Math.max(1, dayOf(end) - dayOf(now));
}

/** Hiện thanh báo khi còn ít nhất 1 và nhiều nhất `EXPIRY_BANNER_DAYS` ngày. */
export function shouldShowExpiryBanner(end: Date | null, now: Date): boolean {
  if (!end) return false;
  const d = daysLeftVn(end, now);
  return d >= 1 && d <= EXPIRY_BANNER_DAYS;
}

/**
 * Gói "đứng tên" để hiện (cùng luật `getEffectivePlan` của core-lms): `sortOrder` cao nhất,
 * hoà thì `endsAt` xa hơn. Nhận danh sách đã nạp để thanh báo khỏi truy vấn lại.
 */
export function pickDisplayPlan<T extends { sortOrder: number; endsAt: Date }>(subs: T[]): T | null {
  if (subs.length === 0) return null;
  return subs.reduce((best, s) =>
    s.sortOrder > best.sortOrder || (s.sortOrder === best.sortOrder && s.endsAt.getTime() > best.endsAt.getTime())
      ? s
      : best,
  );
}
