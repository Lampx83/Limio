/** Bỏ hoa thường, dấu câu và khoảng trắng thừa: "Giải thích Ed đi!" và "giải thích ed đi" là một câu. */
const gon = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Người dùng có đang hỏi lại đúng một câu đã hỏi trước đó không. Khi đó mô hình nhiệt độ thấp hay chép nguyên câu trả lời cũ. */
export function isRepeatedQuestion(message: string, earlier: string[]): boolean {
  const m = gon(message);
  return m !== "" && earlier.some((e) => gon(e) === m);
}
