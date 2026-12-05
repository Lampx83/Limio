import type { SectionTabId } from "./sectionTabs";

/**
 * Khối nào hiện ở trang lớp và trang buổi khi có điểm danh QR (CENTER.C2-QR). Lớp ngoài trung tâm chỉ thêm đúng
 * phần điểm danh đã có dữ liệu; lớp trung tâm giữ nguyên hai tab.
 */
export function qrClassBlocks(input: { centerEnabled: boolean; hasAttendanceData: boolean; tab: SectionTabId | null }): {
  summary: boolean;
  meetingList: boolean;
} {
  if (input.centerEnabled) return { summary: input.tab === "hoc-vien", meetingList: false };
  return { summary: input.hasAttendanceData, meetingList: input.hasAttendanceData };
}

/** Thẻ "giáo viên bắt đầu buổi" và "kết thúc buổi" chỉ dành cho buổi dạy thật của khoá trung tâm. */
export function meetingCards(input: { centerCourse: boolean; adhoc: boolean }): { checkIn: boolean; close: boolean } {
  const teaching = input.centerCourse && !input.adhoc;
  return { checkIn: teaching, close: teaching };
}
