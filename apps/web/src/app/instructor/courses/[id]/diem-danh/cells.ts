import type { AttendanceEditLock, AttendanceOverviewRow } from "@feedbackme/core-lms";
import { ATTENDANCE_CELL_TEXT as TEXT } from "@/lib/attendanceOverviewView";

export type CellStatus = AttendanceOverviewRow["cells"][number];
export type QuizScore = AttendanceOverviewRow["scores"][number];

/** Chữ trong ô của bảng, cùng tên trạng thái với trang buổi. */
export const CELL: Record<NonNullable<CellStatus> | "none", { text: string; tone: string }> = {
  present: { text: TEXT.present, tone: "bg-success-100 text-success-700" },
  late: { text: TEXT.late, tone: "bg-yellow-100 text-yellow-800" },
  absent: { text: TEXT.absent, tone: "bg-danger-100 text-danger-700" },
  excused: { text: TEXT.excused, tone: "bg-sky-100 text-sky-700" },
  none: { text: TEXT.none, tone: "text-faint" },
};

export const LOCK_TEXT: Record<AttendanceEditLock, string> = {
  closed: "Đã quá hạn sửa (7 ngày sau buổi học)",
  not_assigned: "Buổi này không xếp thầy/cô dạy",
  not_open: "Chưa đến giờ điểm danh",
};

/** Chữ đọc được của một ô: trạng thái, kèm điểm quiz nếu có. */
export const cellText = (status: CellStatus, score: QuizScore) => `${CELL[status ?? "none"].text}${score ? `, quiz ${score.correct}/${score.total} câu đúng` : ""}`;
