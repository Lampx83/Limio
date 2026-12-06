-- Câu người học tự đặt với thẻ từ, kèm hình vẽ từ câu đó.
CREATE TABLE "LearnerOwnSentence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "contentItemId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "sentence" TEXT NOT NULL,
    "corrected" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "usesTerm" BOOLEAN NOT NULL,
    "scene" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "pictureKey" TEXT,
    "pictureTries" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearnerOwnSentence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LearnerOwnSentence_userId_itemId_key" ON "LearnerOwnSentence"("userId", "itemId");
CREATE INDEX "LearnerOwnSentence_userId_courseId_idx" ON "LearnerOwnSentence"("userId", "courseId");
CREATE INDEX "LearnerOwnSentence_contentItemId_idx" ON "LearnerOwnSentence"("contentItemId");
CREATE INDEX "LearnerOwnSentence_pictureKey_updatedAt_idx" ON "LearnerOwnSentence"("pictureKey", "updatedAt");

ALTER TABLE "LearnerOwnSentence" ADD CONSTRAINT "LearnerOwnSentence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearnerOwnSentence" ADD CONSTRAINT "LearnerOwnSentence_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearnerOwnSentence" ADD CONSTRAINT "LearnerOwnSentence_contentItemId_fkey" FOREIGN KEY ("contentItemId") REFERENCES "ContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
