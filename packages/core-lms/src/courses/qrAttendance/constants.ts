/** CENTER.C2-QR — hằng số điểm danh bằng mã QR (docs/superpowers/specs/2026-12-03-diem-danh-qr-design.md). */

/** Mã QR đổi sau mỗi chu kỳ này. */
export const QR_CYCLE_SEC = 20;
/** Mã của chu kỳ vừa hết vẫn được nhận trong chừng này (quét sát lúc đổi mã). */
export const QR_CODE_GRACE_MS = 5000;
/** Vé vào cấp khi quét: đủ để đăng nhập rồi bấm "Bắt đầu". */
export const QR_TICKET_TTL_MS = 180_000;
/** Bằng chứng quét lại lúc nộp còn hiệu lực. */
export const QR_RESCAN_PROOF_MS = 60_000;
/** Cho trễ mạng khi nộp sát giờ. */
export const QR_SUBMIT_GRACE_MS = 5000;
/** Bắt đầu làm sau giờ vào lớp quá chừng này thì ghi "đi muộn". */
export const QR_LATE_AFTER_MIN = 15;
/** Độ dài buổi tự tạo khi điểm danh ngoài lịch. */
export const QR_ADHOC_DURATION_MIN = 150;
/** Mỗi lần bấm "+2 phút". */
export const QR_EXTEND_SEC = 120;
export const QR_MAX_QUESTIONS = 20;

/** Dạng câu chấm được tự động; câu đúng = được trọn điểm. */
export const QR_QUESTION_TYPES = [
  "mcq",
  "multi",
  "true_false_notgiven",
  "gap_fill",
  "ordering",
  "matching",
  "numerical",
  "drag_drop_fill",
] as const;
