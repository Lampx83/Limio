-- Lưu trữ lần thi khỏi Lịch sử thi. Cột thêm mới, cho phép NULL: ca cũ không đổi.
-- Model ExamSession ánh xạ tới bảng "ExamSchedule".
ALTER TABLE "ExamSchedule" ADD COLUMN "archivedAt" TIMESTAMP(3);
