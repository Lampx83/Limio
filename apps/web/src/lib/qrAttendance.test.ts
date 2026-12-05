import { describe, expect, it } from "vitest";
import { QrAttendanceError } from "@feedbackme/core-lms";
import { QR_ERROR_CODES } from "@feedbackme/shared-types";
import { mapKnownError } from "./apiHelpers";
import { QR_ERROR_TEXT, parseQrEntryUrl, qrEntryUrl, qrRateSubject, qrTicketCookie } from "./qrAttendance";

describe("link QR của điểm danh", () => {
  it("Review 5: link QR giữ tiền tố và đọc lại được", () => {
    const u = qrEntryUrl("https://x.vn", "/limio", "s-1", 42, "abc_-1");
    expect(u).toBe("https://x.vn/limio/api/qr-attendance/enter?s=s-1&t=42&k=abc_-1");
    expect(parseQrEntryUrl(u)).toEqual({ sessionId: "s-1", slot: 42, sig: "abc_-1" });
    expect(parseQrEntryUrl("http://localhost:3000/api/qr-attendance/enter?s=a&t=1&k=b")).toEqual({ sessionId: "a", slot: 1, sig: "b" });
  });

  it("không nhận mã QR khác", () => {
    for (const text of [
      "https://x.vn/thi?code=1",
      "https://x.vn/api/qr-attendance/enter?s=a&t=1",
      "https://x.vn/api/qr-attendance/enter?s=a&t=abc&k=b",
      "https://x.vn/api/qr-attendance/enterx?s=a&t=1&k=b",
      "ABC123",
      "",
    ])
      expect(parseQrEntryUrl(text), text).toBeNull();
  });

  it("Review 5: khoá giới hạn tần suất là người hoặc máy, không bao giờ là IP", () => {
    expect(qrRateSubject("u1", "h")).toBe("u1");
    expect(qrRateSubject(null, "h")).toBe("h");
  });

  it("cookie vé riêng cho từng phiên", () => {
    expect(qrTicketCookie("s-1")).toBe("fbm_qrt_s-1");
  });
});

describe("chữ và mã lỗi", () => {
  it("mọi mã lỗi có chữ hiển thị", () => {
    for (const code of QR_ERROR_CODES) expect(QR_ERROR_TEXT[code], code).toBeTruthy();
    expect(QR_ERROR_TEXT.code_expired).toBe("Mã đã đổi. Quét lại mã đang chiếu.");
    expect(QR_ERROR_TEXT.device_taken).toBe("Máy này đã điểm danh cho người khác trong buổi này.");
  });

  it("lỗi nghiệp vụ thành mã HTTP", () => {
    const status = (code: ConstructorParameters<typeof QrAttendanceError>[0]) => mapKnownError(new QrAttendanceError(code))!.status;
    expect(status("session_not_found")).toBe(404);
    expect(status("bank_not_found")).toBe(404);
    expect(status("validation_failed")).toBe(400);
    for (const code of ["not_in_section", "adhoc_not_allowed", "attempt_other_device"] as const) expect(status(code)).toBe(403);
    for (const code of ["session_closed", "device_taken", "code_expired", "rescan_required", "session_running"] as const) expect(status(code)).toBe(409);
  });
});
