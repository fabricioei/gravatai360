-- Leis e decretos do Portal de Legislação oficial (CESPRO): situação publicada na fonte,
-- identificador externo e data do decreto.
ALTER TABLE "laws" ADD COLUMN "sourceStatus" TEXT;
ALTER TABLE "laws" ADD COLUMN "sourceStatusNote" TEXT;
ALTER TABLE "laws" ADD COLUMN "externalId" TEXT;

ALTER TABLE "decrees" ADD COLUMN "signedAt" DATE;
ALTER TABLE "decrees" ADD COLUMN "sourceStatus" TEXT;
ALTER TABLE "decrees" ADD COLUMN "sourceStatusNote" TEXT;
ALTER TABLE "decrees" ADD COLUMN "externalId" TEXT;

-- CreateIndex
CREATE INDEX "laws_municipalityId_status_year_idx" ON "laws"("municipalityId", "status", "year");

-- CreateIndex
CREATE INDEX "decrees_municipalityId_status_year_idx" ON "decrees"("municipalityId", "status", "year");
