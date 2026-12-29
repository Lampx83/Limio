-- Dấu "bài có câu nhắn người chấm" cạnh đề xuất điểm của AI; null = không thấy (hàng cũ được dò lại lúc đọc).
ALTER TABLE "ExamAnswerAiSuggestion" ADD COLUMN "suspectedInstruction" TEXT;
ALTER TABLE "AssignmentAiGradeSuggestion" ADD COLUMN "suspectedInstruction" TEXT;

-- Khoá đăng nhập một tài khoản mà không xoá gì; null = bình thường.
ALTER TABLE "User" ADD COLUMN "signInLockedAt" TIMESTAMP(3);
