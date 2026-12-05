-- Chụp hạn mức gói lúc tạo hoạt động / phòng / ca thi (null = trần cứng cũ).
ALTER TABLE "ClassroomPoll" ADD COLUMN     "maxResponses" INTEGER;
ALTER TABLE "WordCloud" ADD COLUMN     "maxResponses" INTEGER;
ALTER TABLE "InteractiveBoard" ADD COLUMN     "maxNotes" INTEGER;
ALTER TABLE "GameSession" ADD COLUMN     "maxParticipants" INTEGER;
ALTER TABLE "ExamSchedule" ADD COLUMN     "createdById" TEXT;

CREATE INDEX "ExamSchedule_createdById_idx" ON "ExamSchedule"("createdById");

ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
