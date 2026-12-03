-- "Qual é a sua opinião?" nas páginas de projeto de lei: uma posição por conta.

-- CreateTable
CREATE TABLE "bill_opinions" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "option" "ConsultationOption" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bill_opinions_pkey" PRIMARY KEY ("projectId","userId")
);

-- CreateIndex
CREATE INDEX "bill_opinions_userId_idx" ON "bill_opinions"("userId");

-- AddForeignKey
ALTER TABLE "bill_opinions" ADD CONSTRAINT "bill_opinions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_opinions" ADD CONSTRAINT "bill_opinions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

