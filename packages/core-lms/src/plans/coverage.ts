/**
 * Hàm thuần về thời hạn gói (docs/tieu-chi/goi-tai-khoan.md §5.6): cộng kỳ theo lịch giờ VN
 * và ngày phủ liên tục của nhiều thuê bao.
 */

const VN_OFFSET_MS = 7 * 3600_000;

/**
 * Cộng `months` tháng theo lịch giờ VN, giữ nguyên giờ-phút-giây giờ VN. Ngày không có ở tháng
 * đích (31/01 + 1 tháng) rơi về ngày cuối tháng đó (28 hoặc 29/02), không tràn sang tháng sau.
 */
export function addVnMonths(d: Date, months: number): Date {
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth() + months;
  // Ngày 0 của tháng (m + 1) = ngày cuối của tháng m (Date.UTC tự chuẩn hoá tháng âm/vượt 11).
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(vn.getUTCDate(), lastDay);
  const vnTarget = Date.UTC(
    y,
    m,
    day,
    vn.getUTCHours(),
    vn.getUTCMinutes(),
    vn.getUTCSeconds(),
    vn.getUTCMilliseconds(),
  );
  return new Date(vnTarget - VN_OFFSET_MS);
}

/**
 * Mốc cuối của khoảng phủ liên tục bắt đầu từ `now`: `null` khi không dòng nào phủ `now`
 * (`startsAt <= now < endsAt`); có thì đi từ `endsAt` xa nhất của các dòng phủ `now`, nối tiếp
 * mọi dòng bắt đầu không muộn hơn mốc hiện tại (liền hoặc chồng), trả mốc xa nhất.
 * Người gọi tự lọc dòng đã huỷ.
 */
export function coverageEnd(subs: { startsAt: Date; endsAt: Date }[], now: Date): Date | null {
  const t = now.getTime();
  let end: number | null = null;
  for (const s of subs) {
    if (s.startsAt.getTime() <= t && t < s.endsAt.getTime()) {
      end = end === null ? s.endsAt.getTime() : Math.max(end, s.endsAt.getTime());
    }
  }
  if (end === null) return null;
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of subs) {
      if (s.startsAt.getTime() <= end && s.endsAt.getTime() > end) {
        end = s.endsAt.getTime();
        grew = true;
      }
    }
  }
  return new Date(end);
}

/** Ngày giờ VN dạng `YYYY-MM-DD` của một mốc (dùng làm khoá, không để hiện). */
export function vnIsoDay(d: Date): string {
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Ngày cuối còn dùng được của một gói, dạng `dd/mm/yyyy` giờ VN. `endsAt` là mốc loại trừ
 * (gói hết lúc 00:00 ngày 01/03 thì ngày dùng cuối là 28/02), nên lấy `endsAt − 1 ms`.
 * Hiện kèm "đến hết ngày …".
 */
export function lastCoveredDayVn(endsAt: Date): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(endsAt.getTime() - 1));
}
