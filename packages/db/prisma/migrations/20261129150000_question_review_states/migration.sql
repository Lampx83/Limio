-- CreateTable
CREATE TABLE "QuestionReviewState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "intervalDays" INTEGER NOT NULL DEFAULT 0,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "lapses" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "introducedAt" TIMESTAMP(3) NOT NULL,
    "lastReviewedAt" TIMESTAMP(3),
    "lastCorrect" BOOLEAN,
    "lastReviewId" TEXT,

    CONSTRAINT "QuestionReviewState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuestionReviewState_userId_questionId_key" ON "QuestionReviewState"("userId", "questionId");

-- CreateIndex
CREATE INDEX "QuestionReviewState_userId_dueAt_idx" ON "QuestionReviewState"("userId", "dueAt");

-- CreateIndex
CREATE INDEX "QuestionReviewState_userId_courseId_dueAt_idx" ON "QuestionReviewState"("userId", "courseId", "dueAt");

-- CreateIndex
CREATE INDEX "QuestionReviewState_questionId_idx" ON "QuestionReviewState"("questionId");

-- AddForeignKey
ALTER TABLE "QuestionReviewState" ADD CONSTRAINT "QuestionReviewState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReviewState" ADD CONSTRAINT "QuestionReviewState_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionReviewState" ADD CONSTRAINT "QuestionReviewState_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "QuizQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
