/** Bốn mức của bài kiểm tra đầu vào, từ thấp đến cao. Mã lưu trong DB, nhãn hiện cho người dùng. */
export const PLACEMENT_LEVELS = ["A1-A2", "A2-B1", "B1-B2", "B2-C1"] as const;
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];
/** Dấu cách không ngắt để tên mức không bị xuống dòng giữa chừng. */
export const PLACEMENT_LEVEL_LABELS: Record<PlacementLevel, string> = { "A1-A2": "A1\u00a0→\u00a0A2", "A2-B1": "A2\u00a0→\u00a0B1", "B1-B2": "B1\u00a0→\u00a0B2", "B2-C1": "B2\u00a0→\u00a0C1" };
/** Điểm thô tối thiểu của từng mức; thiếu mức nào là đề không xếp tới mức đó. */
export type PlacementMinScores = Partial<Record<PlacementLevel, number>>;
