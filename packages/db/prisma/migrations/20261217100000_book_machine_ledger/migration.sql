-- CreateTable
CREATE TABLE "BmSeries" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "gaps" JSONB NOT NULL DEFAULT '[]',
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BmSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BmGroup" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "parentId" TEXT,
    "seenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BmGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BmNucleus" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "seenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BmNucleus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BmPlacement" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "nucleusId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BmPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BmRelation" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fromType" TEXT NOT NULL,
    "fromCode" TEXT NOT NULL,
    "toType" TEXT NOT NULL,
    "toCode" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BmRelation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BmSeries_key_key" ON "BmSeries"("key");

-- CreateIndex
CREATE INDEX "BmGroup_seriesId_tier_orderIndex_idx" ON "BmGroup"("seriesId", "tier", "orderIndex");

-- CreateIndex
CREATE INDEX "BmGroup_parentId_idx" ON "BmGroup"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "BmGroup_seriesId_code_key" ON "BmGroup"("seriesId", "code");

-- CreateIndex
CREATE INDEX "BmNucleus_seriesId_kind_idx" ON "BmNucleus"("seriesId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "BmNucleus_seriesId_key_key" ON "BmNucleus"("seriesId", "key");

-- CreateIndex
CREATE INDEX "BmPlacement_nucleusId_idx" ON "BmPlacement"("nucleusId");

-- CreateIndex
CREATE UNIQUE INDEX "BmPlacement_lessonId_nucleusId_key" ON "BmPlacement"("lessonId", "nucleusId");

-- CreateIndex
CREATE UNIQUE INDEX "BmRelation_seriesId_kind_fromType_fromCode_toType_toCode_key" ON "BmRelation"("seriesId", "kind", "fromType", "fromCode", "toType", "toCode");

-- AddForeignKey
ALTER TABLE "BmGroup" ADD CONSTRAINT "BmGroup_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "BmSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BmGroup" ADD CONSTRAINT "BmGroup_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BmGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BmNucleus" ADD CONSTRAINT "BmNucleus_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "BmSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BmPlacement" ADD CONSTRAINT "BmPlacement_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "BmGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BmPlacement" ADD CONSTRAINT "BmPlacement_nucleusId_fkey" FOREIGN KEY ("nucleusId") REFERENCES "BmNucleus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BmRelation" ADD CONSTRAINT "BmRelation_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "BmSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

