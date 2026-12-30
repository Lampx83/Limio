import type { ListeningStrategyCode, PostEffective } from "@feedbackme/shared-types";

/**
 * 16 chiến lược nghe (thiết kế §5.2, duyệt 29/12/2026). `action` là câu soạn sẵn sinh viên đọc khi không dùng được AI, và cũng là
 * việc duy nhất AI được diễn đạt lại: sửa chiến lược thì sửa ở đây, không sửa trong prompt.
 */
export const LISTENING_STRATEGIES: Record<ListeningStrategyCode, { name: string; action: string }> = {
  CL1: { name: "Ghi số theo cụm", action: "Khi nghe số điện thoại, bạn hãy nghe hết một cụm 3–4 chữ số rồi mới viết cụm đó xuống." },
  CL2: { name: "Nghe đánh vần từng chữ", action: "Khi người nói đánh vần, bạn viết ngay từng chữ cái. Trước bài nghe, hãy ôn các chữ dễ nhầm A/E/I, G/J và B/P/V." },
  CL3: { name: "Nghe lần 1 chỉ lấy ý chính", action: "Ở lần nghe đầu, bạn chưa viết gì mà chỉ trả lời ba câu hỏi: ai đang nói, ở đâu và cần gì." },
  CL4: { name: "Đoán loại thông tin trước khi nghe", action: "Trước khi bật audio, bạn đọc form và ghi cạnh mỗi ô loại thông tin cần nghe, ví dụ tên, số hay ngày." },
  CL5: { name: "Giảm tốc độ rồi trở lại", action: "Bạn nghe lần đầu ở tốc độ 0.75×, sau đó nghe lại ở tốc độ 1×." },
  CL6: { name: "Tạm dừng, nghe lại đúng đoạn sai", action: "Bạn chỉ nghe lại câu có ô làm sai, nhiều nhất 3 lần, thay vì nghe lại cả bài." },
  CL7: { name: "Shadowing để quen nối âm", action: "Khi shadowing, bạn đọc theo từng câu và chú ý chỗ hai từ được nối liền nhau." },
  CL8: { name: "Nghe âm cuối và cặp âm gần giống", action: "Khi xem lời thoại, bạn gạch chân âm cuối của những từ mình nghe sót rồi nghe lại riêng các từ đó." },
  CL9: { name: "Bám vào từ được nhấn", action: "Bạn lắng nghe những từ người nói nhấn mạnh và chỉ ghi các từ đó." },
  CL10: { name: "Học từ khoá trước", action: "Ở phần Pre, bạn nghe và đọc to mỗi từ khoá hai lần trước khi vào bài." },
  CL11: { name: "Đoán nghĩa, bỏ qua từ lạ", action: "Gặp từ lạ, bạn cứ nghe tiếp và đoán nghĩa của từ đó từ câu sau." },
  CL12: { name: "Ghi từ khoá, viết tắt", action: "Mỗi ô bạn ghi không quá 3 từ và dùng ký hiệu viết tắt của riêng mình." },
  CL13: { name: "Shadowing không nhìn chữ trước", action: "Lượt shadowing đầu tiên bạn chỉ đọc theo bằng tai, đến lượt sau mới nhìn lời thoại." },
  CL14: { name: "Nghe từng phần ngắn", action: "Sau mỗi hội thoại, bạn nghỉ 30 giây và đặt cho mình một câu hỏi trước khi nghe hội thoại tiếp theo." },
  CL15: { name: "Nghe một lượt để làm quen giọng", action: "Lượt nghe đầu bạn không làm bài, chỉ làm quen với giọng nói và tốc độ của người nói." },
  CL16: { name: "Nghe ngữ điệu và từ chỉ cảm xúc", action: "Bạn đánh dấu chỗ giọng lên hoặc xuống và các từ như great, sorry." },
};

/** Thứ tự mã, tiêu chí cuối khi bằng điểm. */
export const STRATEGY_ORDER = Object.keys(LISTENING_STRATEGIES) as ListeningStrategyCode[];

/** Điều sinh viên báo là hiệu quả (câu 6) ứng với chiến lược nào: đã làm tốt thì không gợi ý lại như điều mới. */
export const EFFECTIVE_STRATEGY: Partial<Record<PostEffective, ListeningStrategyCode>> = {
  main_first: "CL3",
  slow_down: "CL5",
  keyword_notes: "CL12",
  skip_hard_words: "CL11",
  pause_replay: "CL6",
  shadowing: "CL7",
};
