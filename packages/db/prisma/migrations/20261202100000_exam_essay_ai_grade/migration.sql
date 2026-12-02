-- CreateTable
CREATE TABLE "ExamAiGradeBatch" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "questionId" TEXT,
    "startedById" TEXT NOT NULL,
    "status" "AiGradeBatchStatus" NOT NULL DEFAULT 'running',
    "queue" JSONB NOT NULL,
    "total" INTEGER NOT NULL,
    "done" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "stopRequested" BOOLEAN NOT NULL DEFAULT false,
    "haltReason" TEXT,
    "problems" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ExamAiGradeBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamAnswerAiSuggestion" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "suggestedScore" DOUBLE PRECISION NOT NULL,
    "reasoning" TEXT NOT NULL,
    "rubricHash" TEXT NOT NULL,
    "hadRubric" BOOLEAN NOT NULL DEFAULT false,
    "tokensUsed" INTEGER,
    "batchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamAnswerAiSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamAiGradeBatch_examId_status_idx" ON "ExamAiGradeBatch"("examId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ExamAnswerAiSuggestion_answerId_key" ON "ExamAnswerAiSuggestion"("answerId");

-- CreateIndex
CREATE INDEX "ExamAnswerAiSuggestion_questionId_idx" ON "ExamAnswerAiSuggestion"("questionId");

-- AddForeignKey
ALTER TABLE "ExamAiGradeBatch" ADD CONSTRAINT "ExamAiGradeBatch_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAiGradeBatch" ADD CONSTRAINT "ExamAiGradeBatch_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAnswerAiSuggestion" ADD CONSTRAINT "ExamAnswerAiSuggestion_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "ExamAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tối đa MỘT lô chấm tự luận đang chạy cho mỗi đề. Prisma không diễn đạt được chỉ mục duy nhất từng phần nên nằm ở
-- SQL thô (DB dựng bằng `db push` thì thiếu — kiểm sau mỗi lần push).
CREATE UNIQUE INDEX "ExamAiGradeBatch_one_running_per_exam" ON "ExamAiGradeBatch"("examId") WHERE "status" = 'running';
