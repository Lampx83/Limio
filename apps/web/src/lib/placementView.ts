import { PLACEMENT_LEVEL_LABELS } from "@feedbackme/shared-types";
import type { PlacementResult } from "@feedbackme/core-lms";
import { formatScore } from "@/lib/formatScore";

/** Kết quả đầu vào của một sinh viên, cho người dạy đọc. */
export function placementText(p: Pick<PlacementResult, "state" | "level" | "score" | "totalPoints">): string {
  if (p.state === "todo") return "Chưa làm";
  if (p.state === "doing") return "Đang làm";
  if (p.state === "waiting" || !p.level || p.score === null) return "Chờ chấm";
  return `${PLACEMENT_LEVEL_LABELS[p.level]} (${formatScore(p.score)}/${formatScore(p.totalPoints)} điểm)`;
}
