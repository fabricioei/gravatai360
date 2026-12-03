-- CreateTable
CREATE TABLE "representative_elections" (
    "id" TEXT NOT NULL,
    "representativeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "office" "RepresentativeOffice" NOT NULL,
    "turn" INTEGER NOT NULL DEFAULT 1,
    "candidateNumber" TEXT,
    "partyAcronym" TEXT,
    "result" TEXT NOT NULL,
    "votes" INTEGER,
    "tseCandidateId" TEXT,
    "declaredAssetsTotal" DECIMAL(16,2),
    "declaredAssetsCount" INTEGER,
    "sourceUrl" TEXT NOT NULL,
    "votesSourceUrl" TEXT,
    "assetsSourceUrl" TEXT,

    CONSTRAINT "representative_elections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "representative_elections_representativeId_year_office_key" ON "representative_elections"("representativeId", "year", "office");

-- AddForeignKey
ALTER TABLE "representative_elections" ADD CONSTRAINT "representative_elections_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
