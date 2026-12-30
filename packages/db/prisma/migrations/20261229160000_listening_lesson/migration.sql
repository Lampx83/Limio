-- A2 Listening Practice: khối bài nghe ba giai đoạn, bài làm và gợi ý chiến lược.
-- AlterEnum
ALTER TYPE "ContentType" ADD VALUE 'listening_lesson';

-- CreateTable
CREATE TABLE "ListeningProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contentItemId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "pre" JSONB,
    "preSubmittedAt" TIMESTAMP(3),
    "work" JSONB NOT NULL DEFAULT '{}',
    "post" JSONB,
    "postSubmittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListeningProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListeningAdvice" (
    "id" TEXT NOT NULL,
    "progressId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "strategies" JSONB NOT NULL,
    "decision" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "rulesVersion" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "model" TEXT,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "level" "FeedbackLevel" NOT NULL,
    "levels" JSONB NOT NULL,
    "elaboration" "FeedbackElaboration" NOT NULL,
    "sourceKind" "FeedbackSourceKind" NOT NULL,
    "generationContext" JSONB NOT NULL,
    "feedbackDeliveryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningAdvice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListeningProgress_userId_courseId_postSubmittedAt_idx" ON "ListeningProgress"("userId", "courseId", "postSubmittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningProgress_userId_contentItemId_key" ON "ListeningProgress"("userId", "contentItemId");

-- CreateIndex
CREATE INDEX "ListeningAdvice_progressId_createdAt_idx" ON "ListeningAdvice"("progressId", "createdAt");

-- CreateIndex
CREATE INDEX "ListeningAdvice_userId_createdAt_idx" ON "ListeningAdvice"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "ListeningProgress" ADD CONSTRAINT "ListeningProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningProgress" ADD CONSTRAINT "ListeningProgress_contentItemId_fkey" FOREIGN KEY ("contentItemId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningAdvice" ADD CONSTRAINT "ListeningAdvice_progressId_fkey" FOREIGN KEY ("progressId") REFERENCES "ListeningProgress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningAdvice" ADD CONSTRAINT "ListeningAdvice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

