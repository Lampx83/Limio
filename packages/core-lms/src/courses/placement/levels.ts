import { PLACEMENT_LEVELS, type PlacementLevel, type PlacementMinScores } from "@feedbackme/shared-types";

/** Mức cao nhất mà điểm đạt tới. Mức đầu luôn từ 0 nên điểm nào cũng có mức. */
export function placementLevelFor(score: number, minScores: PlacementMinScores): PlacementLevel {
  let level: PlacementLevel = PLACEMENT_LEVELS[0];
  for (const l of PLACEMENT_LEVELS) {
    const min = minScores[l];
    // Dung sai cho điểm lẻ cộng dồn (0.1 + 0.2).
    if (min !== undefined && score + 1e-9 >= min) level = l;
  }
  return level;
}

export type PlacementScoreProblem = "first_not_zero" | "not_increasing" | "above_total";

export function placementScoreProblem(minScores: PlacementMinScores, totalPoints: number): PlacementScoreProblem | null {
  if (minScores[PLACEMENT_LEVELS[0]] !== 0) return "first_not_zero";
  let prev = -1;
  for (const l of PLACEMENT_LEVELS) {
    const min = minScores[l];
    if (min === undefined) continue;
    if (min <= prev) return "not_increasing";
    if (min > totalPoints) return "above_total";
    prev = min;
  }
  return null;
}
