-- Publicação repetida da mesma compra no PNCP (ver linkPncpTwins).
ALTER TABLE "procurements" ADD COLUMN "duplicateOfId" TEXT;

CREATE INDEX "procurements_duplicateOfId_idx" ON "procurements"("duplicateOfId");

ALTER TABLE "procurements" ADD CONSTRAINT "procurements_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "procurements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
