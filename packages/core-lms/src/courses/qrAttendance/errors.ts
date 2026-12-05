import type { QrErrorCode } from "@feedbackme/shared-types";

export class QrAttendanceError extends Error {
  constructor(
    public readonly code: QrErrorCode,
    public readonly details?: unknown,
  ) {
    super(code);
  }
}
