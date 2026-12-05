/** Chặng của phiên điểm danh QR (hàm thuần). */
import { QR_SUBMIT_GRACE_MS, QR_TICKET_TTL_MS } from "./constants";

export type QrPhase = "open" | "submit_only" | "ended";

/** `openDeadlines` = hạn của các lượt còn đang làm. */
export function qrPhase(s: { intakeClosesAt: Date; endedAt: Date | null }, openDeadlines: Date[], now: Date): QrPhase {
  if (s.endedAt) return "ended";
  const t = now.getTime();
  const intake = s.intakeClosesAt.getTime();
  if (t < intake) return "open";
  // Vé của người quét sát giờ đóng còn hiệu lực, hoặc còn người đang làm dở.
  if (t <= intake + QR_TICKET_TTL_MS || openDeadlines.some((d) => t <= d.getTime() + QR_SUBMIT_GRACE_MS)) return "submit_only";
  return "ended";
}
