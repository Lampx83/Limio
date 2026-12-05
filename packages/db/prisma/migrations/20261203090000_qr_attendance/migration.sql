-- CreateEnum
CREATE TYPE "AttendanceMethod" AS ENUM ('manual', 'qr', 'bulk_absent');

-- AlterTable
ALTER TABLE "ClassMeeting" ADD COLUMN     "adhoc" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "StudentAttendance" ADD COLUMN     "method" "AttendanceMethod" NOT NULL DEFAULT 'manual';

-- CreateTable
CREATE TABLE "QrAttendanceSession" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "openedById" TEXT,
    "secret" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "questions" JSONB NOT NULL,
    "intakeClosesAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "endedManually" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrAttendanceSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrAttendanceAttempt" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceHash" TEXT NOT NULL,
    "entrySlot" INTEGER NOT NULL,
    "questionIds" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "rescanAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "autoSubmitted" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" TIMESTAMP(3),
    "correctCount" INTEGER,
    "passed" BOOLEAN,

    CONSTRAINT "QrAttendanceAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrAttendanceDevice" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "deviceHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrAttendanceDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrAttendanceDeviceBlock" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "deviceHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrAttendanceDeviceBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QrAttendanceSession_meetingId_createdAt_idx" ON "QrAttendanceSession"("meetingId", "createdAt");

-- CreateIndex
CREATE INDEX "QrAttendanceAttempt_userId_startedAt_idx" ON "QrAttendanceAttempt"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "QrAttendanceAttempt_deviceHash_idx" ON "QrAttendanceAttempt"("deviceHash");

-- CreateIndex
CREATE UNIQUE INDEX "QrAttendanceAttempt_sessionId_userId_key" ON "QrAttendanceAttempt"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "QrAttendanceDevice_userId_idx" ON "QrAttendanceDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "QrAttendanceDevice_meetingId_deviceHash_key" ON "QrAttendanceDevice"("meetingId", "deviceHash");

-- CreateIndex
CREATE INDEX "QrAttendanceDeviceBlock_sessionId_idx" ON "QrAttendanceDeviceBlock"("sessionId");

-- CreateIndex
CREATE INDEX "QrAttendanceDeviceBlock_userId_idx" ON "QrAttendanceDeviceBlock"("userId");

-- AddForeignKey
ALTER TABLE "QrAttendanceSession" ADD CONSTRAINT "QrAttendanceSession_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "ClassMeeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceSession" ADD CONSTRAINT "QrAttendanceSession_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceAttempt" ADD CONSTRAINT "QrAttendanceAttempt_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "QrAttendanceSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceAttempt" ADD CONSTRAINT "QrAttendanceAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceDevice" ADD CONSTRAINT "QrAttendanceDevice_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "ClassMeeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceDevice" ADD CONSTRAINT "QrAttendanceDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceDeviceBlock" ADD CONSTRAINT "QrAttendanceDeviceBlock_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "QrAttendanceSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceDeviceBlock" ADD CONSTRAINT "QrAttendanceDeviceBlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrAttendanceDeviceBlock" ADD CONSTRAINT "QrAttendanceDeviceBlock_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Mỗi buổi tối đa một phiên chưa kết thúc. Prisma không khai báo được chỉ mục từng phần nên DB dựng bằng `db push` sẽ thiếu.
CREATE UNIQUE INDEX "QrAttendanceSession_meeting_running_key" ON "QrAttendanceSession"("meetingId") WHERE "endedAt" IS NULL;
