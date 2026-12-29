-- Đo lường cho nghiên cứu và cải tiến (docs/du-lieu-nghien-cuu.md). Chỉ THÊM: cột mới đều null, không đổi cột cũ.
ALTER TABLE "OralExamTurn"
  ADD COLUMN "inputMode" TEXT,
  ADD COLUMN "modelRequested" TEXT,
  ADD COLUMN "modelServed" TEXT,
  ADD COLUMN "fallback" BOOLEAN,
  ADD COLUMN "latencyMs" INTEGER,
  ADD COLUMN "promptVersion" TEXT;

CREATE TABLE "AiCallLog" (
    "id" BIGSERIAL NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "feature" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "modelRequested" TEXT,
    "modelServed" TEXT,
    "promptVersion" TEXT,
    "fallback" BOOLEAN,
    "tokensInput" INTEGER,
    "tokensOutput" INTEGER,
    "latencyMs" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "httpStatus" INTEGER,
    "errorCode" TEXT,
    "refType" TEXT,
    "refId" TEXT,

    CONSTRAINT "AiCallLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AiCallLog_occurredAt_idx" ON "AiCallLog"("occurredAt");
CREATE INDEX "AiCallLog_feature_occurredAt_idx" ON "AiCallLog"("feature", "occurredAt");
CREATE INDEX "AiCallLog_refType_refId_idx" ON "AiCallLog"("refType", "refId");
ALTER TABLE "AiCallLog" ADD CONSTRAINT "AiCallLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "DataQualityReport" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "report" JSONB NOT NULL,

    CONSTRAINT "DataQualityReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DataQualityReport_createdAt_idx" ON "DataQualityReport"("createdAt");
