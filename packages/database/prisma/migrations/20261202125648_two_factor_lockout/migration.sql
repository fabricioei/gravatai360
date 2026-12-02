-- AlterTable
ALTER TABLE "two_factors" ADD COLUMN     "failedVerificationCount" INTEGER DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMPTZ(6),
ADD COLUMN     "verified" BOOLEAN DEFAULT true;

-- CreateIndex
CREATE INDEX "legislative_projects_summary_trgm" ON "legislative_projects" USING GIN ("summary" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "two_factors_secret_idx" ON "two_factors"("secret");
