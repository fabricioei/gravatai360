-- Chaves naturais para importação idempotente (Fase 2)
UPDATE "legislative_votes" SET "roundLabel" = '' WHERE "roundLabel" IS NULL;

-- AlterTable
ALTER TABLE "legislative_votes" ALTER COLUMN "roundLabel" SET NOT NULL,
ALTER COLUMN "roundLabel" SET DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "representative_terms_representativeId_office_startDate_key" ON "representative_terms"("representativeId", "office", "startDate");

