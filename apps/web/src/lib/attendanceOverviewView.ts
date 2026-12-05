/** Phần thuần của bảng tổng hợp điểm danh: tìm, sắp xếp, nhãn cột buổi, số liệu ở trên bảng. */
import { formatDate, formatTime } from "./datetime";

/** Tên trạng thái trong một ô, dùng chung cho bảng trên màn hình và tệp Excel. */
export const ATTENDANCE_CELL_TEXT = {
  present: "Có mặt",
  late: "Muộn",
  absent: "Vắng",
  excused: "Có phép",
  none: "Chưa điểm danh",
} as const;

export type OverviewSort = { key: "name" | "absent" | "rate"; dir: "asc" | "desc" };

type Row = {
  displayName: string;
  email: string;
  present: number;
  late: number;
  absent: number;
  attendedRate: number | null;
  needsAttention: boolean;
};

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

export function filterSortRows<T extends Row>(rows: readonly T[], query: string, sort: OverviewSort): T[] {
  const q = plain(query.trim());
  const dir = sort.dir === "asc" ? 1 : -1;
  const byName = (a: T, b: T) => a.displayName.localeCompare(b.displayName, "vi");
  return rows
    .filter((r) => !q || plain(r.displayName).includes(q) || plain(r.email).includes(q))
    .sort((a, b) => {
      if (sort.key === "name") return dir * byName(a, b);
      if (sort.key === "absent") return dir * (a.absent - b.absent) || byName(a, b);
      // Chưa có số liệu luôn đứng cuối, bất kể chiều sắp xếp.
      if (a.attendedRate === null || b.attendedRate === null)
        return Number(a.attendedRate === null) - Number(b.attendedRate === null) || byName(a, b);
      return dir * (a.attendedRate - b.attendedRate) || byName(a, b);
    });
}

/** Tiêu đề cột: ngày, kèm giờ khi một ngày có hơn một buổi. */
export function meetingColumnLabels(startsAts: readonly string[]): Array<{ day: string; time: string | null }> {
  // vi-VN với riêng ngày và tháng cho ra "03-12", nên cắt từ dạng đầy đủ.
  const days = startsAts.map((s) => formatDate(s).slice(0, 5));
  return days.map((day, i) => ({ day, time: days.filter((d) => d === day).length > 1 ? formatTime(startsAts[i]!) : null }));
}

export function overviewTotals(rows: readonly Row[]): { learners: number; rate: number | null; attention: number } {
  const attended = rows.reduce((n, r) => n + r.present + r.late, 0);
  const counted = attended + rows.reduce((n, r) => n + r.absent, 0);
  return {
    learners: rows.length,
    rate: counted === 0 ? null : attended / counted,
    attention: rows.filter((r) => r.needsAttention).length,
  };
}
