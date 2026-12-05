/** Câu báo lỗi khi ghi điểm danh, dùng chung cho trang buổi và bảng tổng hợp. */
const ERRORS: Record<string, string> = {
  attendance_not_open: "Chưa đến giờ điểm danh. Điểm danh mở từ 30 phút trước giờ học.",
  attendance_closed: "Đã quá hạn sửa điểm danh (7 ngày sau buổi học).",
  meeting_cancelled: "Buổi này đã huỷ nên không điểm danh được.",
  not_in_roster: "Có học viên không còn thuộc lớp này. Tải lại trang rồi thử lại.",
  validation_failed: "Thông tin chưa hợp lệ. Ghi chú tối đa 200 ký tự.",
  forbidden: "Bạn không có quyền điểm danh lớp này.",
};

export const attendanceErrorText = (code?: string) => ERRORS[code ?? ""] ?? `Có lỗi xảy ra${code ? ` (${code})` : ""}. Thử lại sau.`;
