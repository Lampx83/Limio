import type { ComponentDef, NucleusKind, NucleusKindKey } from "./types";

const c = (key: string, label: string, tier: ComponentDef["tier"], needs: string[], extra: Partial<ComponentDef> = {}): ComponentDef => ({ key, label, tier, needs, ...extra });

/**
 * Công thức của từng loại hạt nhân: danh sách thành phần theo thứ tự làm. Thành ngữ lấy đúng những gì một thành ngữ
 * English Idioms đang có (docs: «English Idioms có cái gì là các khoá khác cũng phải có»); `needs` theo `STANDARD_STEPS`.
 */
export const KINDS: Record<NucleusKindKey, NucleusKind> = {
  idiom: {
    key: "idiom",
    label: "Thành ngữ",
    components: [
      c("meaning", "Nghĩa và sắc thái", "nucleus", []),
      c("ipa", "Phiên âm", "nucleus", ["meaning"]),
      c("audio", "Tiếng đọc", "nucleus", ["meaning"], { measure: "am", resource: "gpu" }),
      c("examples", "Ba ví dụ", "nucleus", ["meaning"]),
      c("tip", "Mẹo nhớ", "nucleus", ["meaning"]),
      c("origin", "Chuyện nguồn gốc", "nucleus", ["meaning"], { note: "chỉ làm khi có nguồn thật, không có nguồn thì để trống" }),
      c("origin_picture", "Tranh nguồn gốc", "nucleus", ["origin"], { resource: "gpu" }),
      c("ink_picture", "Tranh mực", "nucleus", ["meaning"], { measure: "tranh", resource: "gpu" }),
      c("film", "Phim bốn cảnh", "nucleus", ["ink_picture"], { measure: "phim", resource: "gpu" }),
      c("short", "Video dọc", "nucleus", ["film"], { resource: "gpu" }),
      c("quiz", "Ba câu hỏi", "nucleus", ["examples"], { measure: "baitap" }),
      c("review_card", "Thẻ ôn", "nucleus", ["meaning"]),
      c("web", "Bài trên web", "lesson", ["meaning", "examples", "tip"], { measure: "chu" }),
      c("flipbook", "Sách lật và PDF", "book", ["ink_picture", "audio", "web"]),
    ],
  },
  vocab: {
    key: "vocab",
    label: "Từ vựng",
    components: [
      c("meaning", "Nghĩa", "nucleus", []),
      c("reading", "Phiên âm", "nucleus", ["meaning"]),
      c("audio", "Tiếng đọc", "nucleus", ["meaning"], { measure: "am", resource: "gpu" }),
      c("example", "Ví dụ", "nucleus", ["meaning"]),
      c("picture", "Tranh", "nucleus", ["meaning"], { measure: "tranh", resource: "gpu" }),
      c("card", "Thẻ lật", "nucleus", ["meaning", "example"]),
      c("quiz", "Câu hỏi", "nucleus", ["example"], { measure: "baitap" }),
    ],
  },
  grammar: {
    key: "grammar",
    label: "Điểm ngữ pháp",
    components: [
      c("rule", "Quy tắc", "nucleus", []),
      c("examples", "Ví dụ", "nucleus", ["rule"]),
      c("quiz", "Bài tập", "nucleus", ["examples"], { measure: "baitap" }),
    ],
  },
};

export function kindOf(key: NucleusKindKey): NucleusKind {
  return KINDS[key];
}
