// Khớp máy chủ (core-lms/courses/qrAttendance/questions.ts), nơi kiểm thật: làm bài từ 15 đến 900 giây.
export const DURATION_SEC_RANGE = { min: 15, max: 900 };
const DEFAULT_SEC_PER_QUESTION = 30;

/** Số phút, bỏ phần lẻ thừa, dấu phẩy thập phân: 90 → "1,5", 180 → "3". */
export function formatMinutes(sec: number): string {
  return String(Math.round((sec / 60) * 100) / 100).replace(".", ",");
}

const clamp = (sec: number) => Math.min(DURATION_SEC_RANGE.max, Math.max(DURATION_SEC_RANGE.min, Math.round(sec)));

/**
 * Thời gian làm bài khi giảng viên để trống ô: nếu mọi câu đều từ một quiz có đặt giờ thì lấy giờ của quiz chia theo số câu
 * (`secPerQuestion` = giờ quiz / số câu của quiz), còn lại 30 giây mỗi câu.
 */
export function defaultDurationSec(perStudent: number, quiz: { title: string; secPerQuestion: number | null } | null): { sec: number; fromQuiz: boolean } {
  if (quiz?.secPerQuestion) return { sec: clamp(quiz.secPerQuestion * perStudent), fromQuiz: true };
  return { sec: clamp(DEFAULT_SEC_PER_QUESTION * perStudent), fromQuiz: false };
}
