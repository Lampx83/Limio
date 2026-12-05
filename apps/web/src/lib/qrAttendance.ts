/** CENTER.C2-QR — phần dùng chung cho cả trình duyệt và máy chủ: link trong mã QR, tên cookie, chữ hiển thị. */
import type { QrFlag } from "@feedbackme/core-lms";
import type { QrErrorCode } from "@feedbackme/shared-types";
import { apiUrl } from "./apiUrl";

/** Bằng QR_CYCLE_SEC của core-lms (có test giữ khớp); trình duyệt không import được mã máy chủ. */
export const QR_CYCLE_MS = 20_000;

export const QR_DEVICE_COOKIE = "fbm_qr_device";
export const qrTicketCookie = (sessionId: string) => `fbm_qrt_${sessionId}`;

const ENTRY_PATH = "/api/qr-attendance/enter";

export function qrEntryUrl(origin: string, basePath: string, sessionId: string, slot: number, sig: string): string {
  const query = new URLSearchParams({ s: sessionId, t: String(slot), k: sig });
  return `${origin}${basePath}${ENTRY_PATH}?${query}`;
}

/** Đọc lại chữ trong mã QR điểm danh; null nếu là mã khác. Nhận mọi tên miền và tiền tố: máy chủ mới là nơi kiểm chữ ký. */
export function parseQrEntryUrl(text: string): { sessionId: string; slot: number; sig: string } | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (!url.pathname.endsWith(ENTRY_PATH)) return null;
  const sessionId = url.searchParams.get("s");
  const slot = url.searchParams.get("t");
  const sig = url.searchParams.get("k");
  if (!sessionId || !sig || !slot || !/^\d+$/.test(slot)) return null;
  return { sessionId, slot: Number(slot), sig };
}

/** Khoá giới hạn tần suất. Không bao giờ dùng IP: cả lớp thường chung một địa chỉ mạng. */
export const qrRateSubject = (userId: string | null, deviceHash: string) => userId ?? deviceHash;

export const QR_ERROR_TEXT: Record<QrErrorCode, string> = {
  validation_failed: "Dữ liệu chưa hợp lệ. Kiểm tra lại rồi thử lại.",
  session_not_found: "Không tìm thấy phiên điểm danh.",
  meeting_not_found: "Không tìm thấy buổi học.",
  section_not_found: "Không tìm thấy lớp.",
  bank_not_found: "Không dùng được ngân hàng câu hỏi này.",
  meeting_not_now: "Buổi đã chọn không diễn ra lúc này.",
  need_makeup_meeting: "Lớp đã đặt lịch nhưng giờ này không có buổi. Thêm bằng “+ Thêm buổi dạy bù”.",
  adhoc_not_allowed: "Giờ này không có buổi nào xếp cho thầy/cô. Chỉ người quản khoá hoặc giảng viên phụ trách lớp tự tạo được buổi.",
  session_running: "Buổi này đang có một phiên điểm danh chạy.",
  session_closed: "Phiên điểm danh đã đóng. Báo giảng viên.",
  intake_closed: "Phiên điểm danh đã đóng. Báo giảng viên.",
  code_expired: "Mã đã đổi. Quét lại mã đang chiếu.",
  ticket_expired: "Đã quá hạn vào. Quét lại mã đang chiếu.",
  not_in_section: "Bạn không thuộc lớp này. Báo giảng viên.",
  device_taken: "Máy này đã điểm danh cho người khác trong buổi này.",
  already_present: "Bạn đã được ghi có mặt buổi này.",
  attempt_not_found: "Chưa có lượt làm. Quét lại mã đang chiếu.",
  attempt_closed: "Đã hết giờ làm bài.",
  attempt_other_device: "Lượt này đang làm trên máy khác. Mở lại trên máy đó hoặc báo giảng viên.",
  rescan_required: "Quét lại mã đang chiếu trước khi nộp.",
  rescan_same_cycle: "Chờ mã đổi rồi quét lại.",
  no_ended_session: "Chưa có phiên điểm danh nào kết thúc ở buổi này.",
};

export const QR_FLAG_TEXT: Record<QrFlag, string> = {
  shared_device_attempt: "Thử dùng chung máy",
  other_persons_device: "Máy của người khác",
  new_device: "Máy lạ",
};

/** Lỗi ngoài bộ mã QR mà các route điểm danh vẫn trả về. */
const OTHER_ERROR_TEXT: Record<string, string> = {
  rate_limited: "Thao tác quá nhanh. Chờ một chút rồi thử lại.",
  unauthorized: "Phiên đăng nhập đã hết. Đăng nhập lại.",
  forbidden: "Bạn không có quyền thực hiện việc này.",
  meeting_cancelled: "Buổi này đã huỷ.",
  attendance_closed: "Đã quá hạn sửa điểm danh của buổi này.",
  attendance_not_open: "Chưa đến giờ ghi điểm danh của buổi này.",
  network: "Mất kết nối. Thử lại.",
};

export type QrResponse<T> = { ok: true; data: T } | { ok: false; status: number; error: string; text: string };

const failure = (status: number, error: string) => ({
  ok: false as const,
  status,
  error,
  text: (QR_ERROR_TEXT as Record<string, string>)[error] ?? OTHER_ERROR_TEXT[error] ?? "Không thực hiện được. Thử lại.",
});

/** Gọi một route điểm danh từ trình duyệt; không ném lỗi, luôn có chữ tiếng Việt khi hỏng. */
export async function qrRequest<T>(path: string, method: "GET" | "POST" | "PUT" = "GET", body?: unknown): Promise<QrResponse<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      method,
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return failure(res.status, data?.error ?? "unknown");
    return { ok: true, data: data as T };
  } catch {
    return failure(0, "network");
  }
}

/** 192000 → "3:12". */
export function qrClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
