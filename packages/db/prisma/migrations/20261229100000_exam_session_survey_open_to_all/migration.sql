-- Phiếu Khảo sát: cho phép người có tài khoản nhưng chưa ghi danh khoá làm phiếu (theo từng ca).
ALTER TABLE "ExamSchedule" ADD COLUMN "surveyOpenToAll" BOOLEAN NOT NULL DEFAULT false;
