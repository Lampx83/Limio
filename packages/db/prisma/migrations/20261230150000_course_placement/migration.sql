-- Kiểm tra đầu vào của khoá luyện nghe: đề nào xếp trình độ, mức điểm, chương thuộc mức nào; và dấu cho làm lại.
-- CreateTable
CREATE TABLE "CoursePlacement" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "minScores" JSONB NOT NULL,
    "moduleLevels" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoursePlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoursePlacementRetake" (
    "placementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoursePlacementRetake_pkey" PRIMARY KEY ("placementId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "CoursePlacement_courseId_key" ON "CoursePlacement"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "CoursePlacement_examId_key" ON "CoursePlacement"("examId");

-- CreateIndex
CREATE INDEX "CoursePlacementRetake_userId_idx" ON "CoursePlacementRetake"("userId");

-- AddForeignKey
ALTER TABLE "CoursePlacement" ADD CONSTRAINT "CoursePlacement_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePlacement" ADD CONSTRAINT "CoursePlacement_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePlacementRetake" ADD CONSTRAINT "CoursePlacementRetake_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "CoursePlacement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePlacementRetake" ADD CONSTRAINT "CoursePlacementRetake_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

