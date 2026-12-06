-- Nhắc ôn thẻ từ vựng qua email (tự bật, mặc định tắt).
ALTER TABLE "Enrollment" ADD COLUMN "reviewReminderOptInAt" TIMESTAMP(3),
ADD COLUMN "reviewReminderSentAt" TIMESTAMP(3);

CREATE INDEX "Enrollment_reviewReminderOptInAt_idx" ON "Enrollment"("reviewReminderOptInAt");
