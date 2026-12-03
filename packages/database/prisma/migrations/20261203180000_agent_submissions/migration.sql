-- Caixa de entrada do OpenBot: notas e sugestões que só vão ao ar depois de revisão humana.
-- CreateTable
CREATE TABLE "agent_submissions" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "excerpts" TEXT[],
    "reference" JSONB,
    "suggestion" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMPTZ(6),
    "newsArticleId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "agent_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_submissions_status_createdAt_idx" ON "agent_submissions"("status", "createdAt");

-- CreateIndex
CREATE INDEX "agent_submissions_sourceUrl_idx" ON "agent_submissions"("sourceUrl");

-- CreateIndex
CREATE UNIQUE INDEX "agent_submissions_agent_externalId_key" ON "agent_submissions"("agent", "externalId");

