/** Cách bày kết quả Gameshow, dùng ở cả máy chủ lẫn trình duyệt nên không được import `results.ts` (có Prisma) lúc chạy. */
import type { QuestionResult } from "./results";

/**
 * Câu sai nhiều nhất lên đầu: tỉ lệ đúng tăng dần (đúng con số hiện trên thẻ câu), bằng nhau thì nhiều lượt sai hơn
 * trước, rồi theo số câu. Câu chưa ai trả lời không có tỉ lệ nên xuống cuối. Không sửa mảng gốc.
 */
export function mostWrongFirst(questions: QuestionResult[]): QuestionResult[] {
  return [...questions].sort(
    (a, b) =>
      (a.correctRate ?? 2) - (b.correctRate ?? 2) ||
      b.answeredCount - b.correctCount - (a.answeredCount - a.correctCount) ||
      a.number - b.number,
  );
}

export const formatRate = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

export const formatSeconds = (ms: number | null) =>
  ms === null ? "–" : `${(ms / 1000).toFixed(1).replace(".", ",")} giây`;
