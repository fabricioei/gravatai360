-- Órgãos que resolvem cada categoria do Meu Bairro. Só acrescenta tabela e coluna opcional.

-- CreateTable
CREATE TABLE "public_agencies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "acronym" TEXT,
    "channels" TEXT,
    "url" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "checkedAt" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "public_agencies_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "report_categories" ADD COLUMN "agencyId" TEXT;

-- AddForeignKey
ALTER TABLE "report_categories" ADD CONSTRAINT "report_categories_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "public_agencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
