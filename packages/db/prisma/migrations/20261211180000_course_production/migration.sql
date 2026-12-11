-- CreateTable
CREATE TABLE "CourseProduction" (
    "courseId" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "sourceName" TEXT,
    "sourceText" TEXT,
    "outline" JSONB,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseProduction_pkey" PRIMARY KEY ("courseId")
);

-- CreateTable
CREATE TABLE "ProductionJob" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "notBefore" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "worker" TEXT,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductionJob_status_courseId_item_idx" ON "ProductionJob"("status", "courseId", "item");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionJob_courseId_item_target_key" ON "ProductionJob"("courseId", "item", "target");

-- AddForeignKey
ALTER TABLE "CourseProduction" ADD CONSTRAINT "CourseProduction_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionJob" ADD CONSTRAINT "ProductionJob_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

