-- Referência de preço de itens (LicitaCon/TCE-RS) e comparação nos itens das licitações.

-- DropIndex
DROP INDEX "procurement_items_procurementId_number_key";

-- AlterTable
ALTER TABLE "procurement_items" ADD COLUMN     "lot" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "result" TEXT,
ADD COLUMN     "year" INTEGER,
ADD COLUMN     "priceKey" TEXT,
ADD COLUMN     "priceStatus" TEXT,
ADD COLUMN     "pricePct" DECIMAL(10,1),
ADD COLUMN     "priceReferenceId" TEXT,
ADD COLUMN     "priceReview" TEXT,
ADD COLUMN     "priceReviewNote" TEXT,
ADD COLUMN     "priceReviewedAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "price_references" (
    "id" TEXT NOT NULL,
    "priceKey" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "agencyCount" INTEGER NOT NULL,
    "median" DECIMAL(18,4) NOT NULL,
    "q1" DECIMAL(18,4) NOT NULL,
    "q3" DECIMAL(18,4) NOT NULL,
    "min" DECIMAL(18,4) NOT NULL,
    "max" DECIMAL(18,4) NOT NULL,
    "samples" JSONB NOT NULL,
    "sourceYears" INTEGER[],
    "sourceUrl" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "computedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_references_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "price_references_priceKey_year_key" ON "price_references"("priceKey", "year");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_items_procurementId_lot_number_key" ON "procurement_items"("procurementId", "lot", "number");

-- CreateIndex
CREATE INDEX "procurement_items_priceKey_year_idx" ON "procurement_items"("priceKey", "year");

-- CreateIndex
CREATE INDEX "procurement_items_priceStatus_idx" ON "procurement_items"("priceStatus");

-- AddForeignKey
ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_priceReferenceId_fkey" FOREIGN KEY ("priceReferenceId") REFERENCES "price_references"("id") ON DELETE SET NULL ON UPDATE CASCADE;
