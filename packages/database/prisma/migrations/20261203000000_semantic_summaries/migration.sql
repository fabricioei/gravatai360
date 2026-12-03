-- CreateTable
CREATE TABLE "search_embeddings" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embedding" vector(1024) NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plain_summaries" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sourceText" TEXT NOT NULL,
    "sourceHash" TEXT NOT NULL,
    "model" TEXT,
    "problems" TEXT[],
    "status" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "generatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMPTZ(6),
    "publishedAt" TIMESTAMPTZ(6),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plain_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "search_embeddings_kind_entityId_model_key" ON "search_embeddings"("kind", "entityId", "model");

-- CreateIndex
CREATE INDEX "plain_summaries_status_idx" ON "plain_summaries"("status");

-- CreateIndex
CREATE UNIQUE INDEX "plain_summaries_kind_entityId_key" ON "plain_summaries"("kind", "entityId");

-- AddForeignKey
ALTER TABLE "plain_summaries" ADD CONSTRAINT "plain_summaries_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Busca por significado: índice HNSW por cosseno (ADR-0005). Fora do schema do Prisma, como o de document_chunks.
CREATE INDEX IF NOT EXISTS "search_embeddings_embedding_hnsw" ON "search_embeddings" USING hnsw ("embedding" vector_cosine_ops) WHERE "embedding" IS NOT NULL;
