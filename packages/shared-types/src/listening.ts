/**
 * A2 Listening Practice — hai phiếu Pre/Post và các kiểu đi giữa core-lms (lưu bài làm) và core-feedback (chọn chiến lược).
 * Câu chữ giữ nguyên theo "Checklist - PRE-LISTENING.docx" và "Checklist - POST-LISTENING.docx"; hai phiếu giống nhau ở mọi bài.
 * Thiết kế: docs/superpowers/specs/2026-12-29-a2-listening-practice-design.md.
 */

/** Loại thông tin của một ô form: cho biết sinh viên hụt ở loại nào. */
export const LISTENING_INFO_KINDS = ["number", "spelling", "datetime", "person", "thing", "idea"] as const;
export type ListeningInfoKind = (typeof LISTENING_INFO_KINDS)[number];

export const PRE_GOALS = {
  main_idea: "Nghe ý chính",
  keywords: "Nghe được một số từ khóa",
  details: "Nghe chi tiết cụ thể",
  attitude: "Nhận diện thái độ",
  argument: "Nhận diện lập luận",
  inference: "Suy luận",
  dictation: "Nghe và chép được từ",
  repeat: "Nghe và nhắc lại hội thoại",
} as const;
export type PreGoal = keyof typeof PRE_GOALS;

export const PRE_STRATEGIES = {
  main_first: "Nghe ý chính trước",
  keywords: "Ghi từ khóa",
  linking: "Chú ý tốc độ / nối âm",
  no_subtitles: "Nghe không phụ đề lần 1",
  structured_notes: "Ghi chú có cấu trúc",
  inference: "Tập trung suy luận",
} as const;
export type PreStrategy = keyof typeof PRE_STRATEGIES;

export const LISTENING_BANDS = { under50: "Dưới 50%", mid: "50–70%", over70: "Trên 70%" } as const;
export type ListeningBand = keyof typeof LISTENING_BANDS;

export const POST_DIFFICULTIES = {
  sounds: "Âm thanh / phát âm",
  speed: "Tốc độ",
  new_words: "Từ mới",
  focus: "Mất tập trung",
  main_vs_detail: "Không phân biệt ý chính – chi tiết",
  attitude: "Không nghe được thái độ / hàm ý",
} as const;
export type PostDifficulty = keyof typeof POST_DIFFICULTIES;

export const POST_EFFECTIVE = {
  main_first: "Nghe lần 1 chỉ lấy ý chính",
  relisten_keywords: "Nghe lại tập trung vào từ khóa / số liệu",
  slow_down: "Giảm tốc độ audio",
  keyword_notes: "Ghi chú từ khóa thay vì viết cả câu",
  no_subtitles: "Nghe không phụ đề lần đầu",
  skip_hard_words: "Bỏ qua từ khó, tập trung phần mình hiểu",
  pause_replay: "Tạm dừng và nghe lại đoạn khó ngay trong lúc nghe",
  shadowing: "Dùng Shadowing (nhắc lại ngay sau người nói) để nhận diện âm tốt hơn",
} as const;
export type PostEffective = keyof typeof POST_EFFECTIVE;

export const POST_ERRORS = {
  similar_sounds: "Không phân biệt được âm gần giống nhau (ví dụ: ship/sheep, live/leave, right/light…)",
  ending_sounds: "Không nghe được âm cuối từ (ending sounds)",
  linking: "Không nhận ra từ khi nói nhanh hoặc nối âm",
  word_stress: "Không nghe được từ vì không nghe được trọng âm của từ",
  unknown_words: "Không biết từ mới nên mất ý chính",
  meaning_in_context: "Nghe đúng từ nhưng không hiểu nghĩa trong ngữ cảnh",
  every_word: "Cố hiểu từng từ nên bỏ lỡ ý chính",
  lost_focus: "Mất tập trung giữa chừng",
  subtitles: "Phụ thuộc quá nhiều vào phụ đề",
  slow_notes: "Không kịp ghi chú hoặc ghi chú quá chậm",
  panic: "Mất bình tĩnh khi nghe giọng lạ hoặc tốc độ nhanh",
  main_vs_detail: "Không phân biệt được ý chính và chi tiết",
  attitude: "Không nghe được thái độ / mục đích của người nói",
} as const;
export type PostError = keyof typeof POST_ERRORS;

export const POST_ERROR_GROUPS: ReadonlyArray<{ title: string; items: readonly PostError[] }> = [
  { title: "Về âm thanh & phát âm", items: ["similar_sounds", "ending_sounds", "linking", "word_stress"] },
  { title: "Về từ vựng", items: ["unknown_words", "meaning_in_context"] },
  { title: "Về tốc độ & chiến lược", items: ["every_word", "lost_focus", "subtitles", "slow_notes", "panic"] },
  { title: "Về kỹ năng", items: ["main_vs_detail", "attitude"] },
];

export const POST_ADJUSTMENTS = {
  slow_first: "Giảm tốc độ audio ở lần nghe đầu",
  more_dictation: "Tăng chép lời thoại",
  relisten: "Nghe lại nhiều lần",
  preview_words: "Xem từ trước",
  less_subtitles: "Giảm phụ thuộc phụ đề",
  focus_notes: "Tập trung ghi chú",
} as const;
export type PostAdjustment = keyof typeof POST_ADJUSTMENTS;

export const POST_PROGRESS = {
  1: "Không tiến bộ hoặc kém hơn buổi trước",
  2: "Tiến bộ rất ít, chưa thấy rõ",
  3: "Tiến bộ vừa phải, nghe ổn hơn một chút",
  4: "Tiến bộ rõ, hiểu tốt hơn và ít lỗi hơn",
  5: "Tiến bộ rất tốt, tự tin và làm chủ bài nghe hơn rõ rệt",
} as const;

/** Ô "Khác" của phiếu Post. */
export const LISTENING_OTHER_MAX = 200;

export interface PreChecklist {
  sawTopic: boolean;
  activatedKnowledge: boolean;
  goals: PreGoal[];
  willSlowDown: boolean;
  prediction: ListeningBand;
  strategies: PreStrategy[];
}

export interface PostChecklist {
  mainIdea: "yes" | "partly" | "no";
  attitude: "yes" | "unclear";
  summary: "yes" | "no";
  goalReached: ListeningBand;
  /** Một hoặc hai mục. */
  difficulties: PostDifficulty[];
  effective: PostEffective[];
  effectiveOther?: string;
  /** Rỗng cùng `noErrors: true` khi sinh viên không gặp lỗi nào. */
  errors: PostError[];
  noErrors: boolean;
  adjustments: PostAdjustment[];
  adjustmentsOther?: string;
  /** Câu 9; vắng khi chưa có buổi trước để so. */
  progress?: 1 | 2 | 3 | 4 | 5;
}

export type ListeningStrategyCode =
  | "CL1" | "CL2" | "CL3" | "CL4" | "CL5" | "CL6" | "CL7" | "CL8"
  | "CL9" | "CL10" | "CL11" | "CL12" | "CL13" | "CL14" | "CL15" | "CL16";

/** Kết quả form ở lần kiểm tra ĐẦU TIÊN, cộng qua các hội thoại đã kiểm tra mà chưa xem lời thoại trước. */
export interface ListeningFormEvidence {
  dialoguesChecked: number;
  byKind: Partial<Record<ListeningInfoKind, { wrong: number; total: number }>>;
}

export interface ListeningEvidence {
  pre: PreChecklist;
  post: PostChecklist;
  form: ListeningFormEvidence;
  /** Chiến lược đã gợi ý ở các bài trước, bài gần nhất đứng đầu. */
  recent: ListeningStrategyCode[][];
}

/** Bằng chứng lúc vừa nộp Pre: phiếu Pre và bài nghe liền trước (nếu có). */
export interface ListeningPreEvidence {
  pre: PreChecklist;
  last: { form: ListeningFormEvidence; strategies: ListeningStrategyCode[]; adjustments: PostAdjustment[] } | null;
}

/** Lời gợi ý đã lưu, đúng những gì sinh viên đọc. */
export interface ListeningAdviceBody {
  observation: string;
  items: Array<{ code: ListeningStrategyCode; name: string; text: string }>;
}
