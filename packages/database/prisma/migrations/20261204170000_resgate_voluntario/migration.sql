-- CreateEnum
CREATE TYPE "RescueModeration" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RescueStepStatus" AS ENUM ('DONE', 'IN_PROGRESS', 'PENDING', 'AWAITING_DEFINITION');

-- CreateEnum
CREATE TYPE "RescueStance" AS ENUM ('SUPPORT', 'AGAINST', 'NONE_FOUND', 'AWAITING_VOTE');

-- CreateEnum
CREATE TYPE "RescueCommitmentStatus" AS ENUM ('FULFILLED', 'IN_PROGRESS', 'AWAITING_RESPONSE', 'DEADLINE_PASSED_UNPROVEN');

-- CreateEnum
CREATE TYPE "RescueDocCategory" AS ENUM ('BILL', 'HEARING_MINUTES', 'COURT_DECISION', 'LEGAL_OPINION', 'NEWS', 'OFFICIAL_NOTE', 'REGULARIZATION', 'PARTICIPATION_REPORT', 'OTHER');

-- CreateTable
CREATE TABLE "rescue_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "rescue_frames" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "phrase" TEXT NOT NULL,
    "tagline" TEXT,
    "theme" TEXT NOT NULL DEFAULT 'red',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_frames_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_supporter_devices" (
    "deviceHash" TEXT NOT NULL,
    "frameSlug" TEXT,
    "format" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rescue_supporter_devices_pkey" PRIMARY KEY ("deviceHash")
);

-- CreateTable
CREATE TABLE "rescue_signatures" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "neighborhoodKey" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "email" TEXT,
    "message" TEXT,
    "messageModeration" "RescueModeration" NOT NULL DEFAULT 'PENDING',
    "publishName" BOOLEAN NOT NULL DEFAULT false,
    "consentVersion" TEXT NOT NULL,
    "consentAt" TIMESTAMPTZ(6) NOT NULL,
    "confirmTokenHash" TEXT,
    "confirmExpiresAt" TIMESTAMPTZ(6),
    "confirmSentAt" TIMESTAMPTZ(6),
    "confirmedAt" TIMESTAMPTZ(6),
    "revokeTokenHash" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rescue_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_messages" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "neighborhood" TEXT,
    "supportFor" TEXT,
    "message" TEXT,
    "photoKey" TEXT,
    "photoConsent" BOOLEAN NOT NULL DEFAULT false,
    "publishConsent" BOOLEAN NOT NULL DEFAULT false,
    "moderation" "RescueModeration" NOT NULL DEFAULT 'PENDING',
    "moderatedById" TEXT,
    "moderatedAt" TIMESTAMPTZ(6),
    "removeTokenHash" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rescue_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_timeline_steps" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "RescueStepStatus" NOT NULL DEFAULT 'AWAITING_DEFINITION',
    "date" DATE,
    "dateNote" TEXT,
    "documentUrl" TEXT,
    "documentLabel" TEXT,
    "sourceUrl" TEXT,
    "sourceLabel" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_timeline_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_rep_positions" (
    "representativeId" TEXT NOT NULL,
    "stance" "RescueStance" NOT NULL DEFAULT 'NONE_FOUND',
    "statement" TEXT,
    "sourceUrl" TEXT,
    "sourceLabel" TEXT,
    "statedAt" DATE,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_rep_positions_pkey" PRIMARY KEY ("representativeId")
);

-- CreateTable
CREATE TABLE "rescue_commitments" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "announcedAt" DATE,
    "deadline" DATE,
    "deadlineLabel" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "sourceLabel" TEXT,
    "status" "RescueCommitmentStatus" NOT NULL DEFAULT 'AWAITING_RESPONSE',
    "updates" JSONB NOT NULL DEFAULT '[]',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_indicators" (
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "value" DECIMAL(18,2),
    "unit" TEXT,
    "source" TEXT,
    "sourceUrl" TEXT,
    "period" TEXT,
    "methodology" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_indicators_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "rescue_documents" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "RescueDocCategory" NOT NULL,
    "date" DATE,
    "url" TEXT NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "summary" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rescue_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_suggestions" (
    "id" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "authorKind" TEXT NOT NULL,
    "name" TEXT,
    "organization" TEXT,
    "text" TEXT NOT NULL,
    "publishName" BOOLEAN NOT NULL DEFAULT false,
    "moderation" "RescueModeration" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rescue_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rescue_updates" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourceLabel" TEXT NOT NULL,
    "documentUrl" TEXT,
    "detectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "RescueModeration" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMPTZ(6),

    CONSTRAINT "rescue_updates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rescue_frames_slug_key" ON "rescue_frames"("slug");

-- CreateIndex
CREATE INDEX "rescue_supporter_devices_createdAt_idx" ON "rescue_supporter_devices"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_signatures_emailHash_key" ON "rescue_signatures"("emailHash");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_signatures_confirmTokenHash_key" ON "rescue_signatures"("confirmTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_signatures_revokeTokenHash_key" ON "rescue_signatures"("revokeTokenHash");

-- CreateIndex
CREATE INDEX "rescue_signatures_confirmedAt_idx" ON "rescue_signatures"("confirmedAt");

-- CreateIndex
CREATE INDEX "rescue_signatures_neighborhoodKey_idx" ON "rescue_signatures"("neighborhoodKey");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_messages_photoKey_key" ON "rescue_messages"("photoKey");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_messages_removeTokenHash_key" ON "rescue_messages"("removeTokenHash");

-- CreateIndex
CREATE INDEX "rescue_messages_moderation_createdAt_idx" ON "rescue_messages"("moderation", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_timeline_steps_slug_key" ON "rescue_timeline_steps"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "rescue_documents_slug_key" ON "rescue_documents"("slug");

-- CreateIndex
CREATE INDEX "rescue_documents_category_date_idx" ON "rescue_documents"("category", "date");

-- CreateIndex
CREATE INDEX "rescue_suggestions_moderation_createdAt_idx" ON "rescue_suggestions"("moderation", "createdAt");

-- CreateIndex
CREATE INDEX "rescue_updates_status_detectedAt_idx" ON "rescue_updates"("status", "detectedAt");

-- AddForeignKey
ALTER TABLE "rescue_rep_positions" ADD CONSTRAINT "rescue_rep_positions_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Conteúdo inicial da campanha. Só estrutura: nenhuma data, número ou resultado é inventado.
-- Etapas nascem "aguardando definição" e indicadores sem valor; a equipe preenche no painel com fonte.
INSERT INTO "rescue_frames" ("id", "slug", "phrase", "tagline", "theme", "sortOrder", "updatedAt") VALUES
  ('rf_eu_apoio', 'eu-apoio', 'EU APOIO O RESGATE VOLUNTÁRIO', 'Gravataí pela Vida', 'red', 1, now()),
  ('rf_pela_vida', 'gravatai-pela-vida', 'GRAVATAÍ PELA VIDA', 'Eu apoio o resgate voluntário', 'blue', 2, now()),
  ('rf_salvar_vidas', 'so-queremos-salvar-vidas', 'SÓ QUEREMOS SALVAR VIDAS', 'Gravataí pela Vida', 'white', 3, now()),
  ('rf_politica', 'politica-permanente', 'RESGATE VOLUNTÁRIO: UMA POLÍTICA PERMANENTE', 'Gravataí pela Vida', 'red', 4, now())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "rescue_timeline_steps" ("id", "slug", "sortOrder", "title", "updatedAt") VALUES
  ('rt01', 'interdicao', 1, 'Interdição dos serviços', now()),
  ('rt02', 'mobilizacao', 2, 'Mobilização da população', now()),
  ('rt03', 'audiencia-publica', 3, 'Audiência pública', now()),
  ('rt04', 'elaboracao', 4, 'Elaboração da proposta', now()),
  ('rt05', 'protocolo', 5, 'Protocolo do Projeto de Lei', now()),
  ('rt06', 'analise-juridica', 6, 'Análise jurídica', now()),
  ('rt07', 'comissoes', 7, 'Análise pelas comissões', now()),
  ('rt08', 'votacao', 8, 'Votação na Câmara', now()),
  ('rt09', 'sancao-ou-veto', 9, 'Sanção ou veto', now()),
  ('rt10', 'regulamentacao', 10, 'Regulamentação', now()),
  ('rt11', 'adequacao', 11, 'Adequação dos grupos', now()),
  ('rt12', 'retomada', 12, 'Retomada regularizada dos atendimentos', now())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "rescue_indicators" ("key", "label", "sortOrder", "unit", "updatedAt") VALUES
  ('ambulancias', 'Ambulâncias', 1, NULL, now()),
  ('voluntarios', 'Voluntários', 2, NULL, now()),
  ('atendimentos', 'Atendimentos realizados', 3, NULL, now()),
  ('tempo_medio', 'Tempo médio de atendimento', 4, 'min', now()),
  ('horas_voluntarias', 'Horas de trabalho voluntário', 5, 'h', now()),
  ('cobertura', 'Cobertura territorial', 6, 'bairros', now()),
  ('economia_estimada', 'Economia potencial estimada', 7, 'R$', now())
ON CONFLICT ("key") DO NOTHING;
