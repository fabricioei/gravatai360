-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "RoleKey" AS ENUM ('SUPERADMIN', 'ADMIN', 'EDITOR', 'MODERATOR', 'ANALYST', 'REPRESENTATIVE', 'CITIZEN');

-- CreateEnum
CREATE TYPE "EditorialStatus" AS ENUM ('IMPORTED', 'VALIDATING', 'VALIDATED', 'AWAITING_REVIEW', 'PUBLISHED', 'CORRECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "DataOrigin" AS ENUM ('AUTOMATED', 'MANUAL_IMPORT', 'EDITORIAL', 'DEMO');

-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('API', 'OPEN_DATA', 'FILE', 'FEED', 'PDF', 'HTML', 'MANUAL');

-- CreateEnum
CREATE TYPE "IntegrationHealth" AS ENUM ('HEALTHY', 'DEGRADED', 'FAILING', 'PAUSED', 'NOT_CONFIGURED', 'MANUAL_ONLY');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RepresentativeOffice" AS ENUM ('MAYOR', 'VICE_MAYOR', 'COUNCILOR');

-- CreateEnum
CREATE TYPE "ContactChannel" AS ENUM ('WHATSAPP', 'INSTAGRAM', 'FACEBOOK', 'EMAIL', 'PHONE', 'WEBSITE', 'X', 'YOUTUBE', 'TIKTOK', 'OTHER');

-- CreateEnum
CREATE TYPE "VoteChoice" AS ENUM ('YES', 'NO', 'ABSTENTION', 'ABSENT', 'IMPEDED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "BillStage" AS ENUM ('FILED', 'IN_COMMITTEE', 'READY_FOR_VOTE', 'APPROVED', 'REJECTED', 'SANCTIONED', 'VETOED', 'PARTIALLY_VETOED', 'PUBLISHED', 'WITHDRAWN', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CommitmentStatus" AS ENUM ('ANNOUNCED', 'PLANNING', 'CONTRACTED', 'IN_PROGRESS', 'COMPLETED', 'SUSPENDED', 'CANCELLED', 'INSUFFICIENT_INFO');

-- CreateEnum
CREATE TYPE "QuestionStatus" AS ENUM ('CREATED', 'MODERATION', 'FORWARDING_AUTHORIZED', 'DELIVERED', 'AWAITING_RESPONSE', 'ANSWERED', 'PUBLISHED', 'FOLLOW_UP', 'REJECTED');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "IdeaStatus" AS ENUM ('DISCUSSION', 'COLLECTING_SUPPORT', 'UNDER_REVIEW', 'FORWARDED', 'ANSWERED', 'CONVERTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ConsultationOption" AS ENUM ('FAVOR', 'AGAINST', 'FAVOR_WITH_CHANGES', 'NEED_INFO');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('POTHOLE', 'LIGHTING', 'FLOODING', 'WASTE', 'SIGNAGE', 'ACCESSIBILITY', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('REGISTERED', 'UNDER_MODERATION', 'FORWARDED', 'ACKNOWLEDGED', 'RESOLVED', 'DUPLICATE', 'REJECTED');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "FollowTarget" AS ENUM ('REPRESENTATIVE', 'BILL', 'TAX', 'PROCUREMENT', 'PUBLIC_WORK', 'NEIGHBORHOOD', 'IDEA', 'QUESTION');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'WEB_PUSH', 'EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "NotificationFrequency" AS ENUM ('IMMEDIATE', 'DAILY', 'WEEKLY', 'OFF');

-- CreateEnum
CREATE TYPE "FeedEventType" AS ENUM ('LAW', 'BILL', 'VOTE', 'PROCUREMENT', 'PUBLIC_WORK', 'TAX_CHANGE', 'RESPONSE', 'CONSULTATION');

-- CreateEnum
CREATE TYPE "BudgetStage" AS ENUM ('FORECAST', 'COLLECTED', 'COMMITTED', 'LIQUIDATED', 'PAID');

-- CreateEnum
CREATE TYPE "TaxKind" AS ENUM ('IPTU', 'ISS', 'ITBI', 'FEE', 'CONTRIBUTION', 'OTHER');

-- CreateEnum
CREATE TYPE "ProcurementModality" AS ENUM ('PREGAO', 'CONCORRENCIA', 'CONCURSO', 'LEILAO', 'DIALOGO_COMPETITIVO', 'DISPENSA', 'INEXIGIBILIDADE', 'CREDENCIAMENTO', 'ATA_REGISTRO_PRECOS', 'OTHER');

-- CreateTable
CREATE TABLE "municipalities" (
    "id" TEXT NOT NULL,
    "ibgeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "state" CHAR(2) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "municipalities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "neighborhoods" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "boundary" geometry(MultiPolygon, 4326),
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "neighborhoods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "twoFactorEnabled" BOOLEAN DEFAULT false,
    "neighborhoodSlug" TEXT,
    "deletedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "token" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ(6),
    "refreshTokenExpiresAt" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "two_factors" (
    "id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "backupCodes" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "two_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passkeys" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "publicKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credentialID" TEXT NOT NULL,
    "counter" INTEGER NOT NULL,
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL,
    "transports" TEXT,
    "aaguid" TEXT,
    "createdAt" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "key" "RoleKey" NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "permissions" (
    "key" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "roleKey" "RoleKey" NOT NULL,
    "permissionKey" TEXT NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("roleKey","permissionKey")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "userId" TEXT NOT NULL,
    "roleKey" "RoleKey" NOT NULL,
    "grantedBy" TEXT,
    "grantedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("userId","roleKey")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "userId" TEXT NOT NULL,
    "fontScale" INTEGER NOT NULL DEFAULT 100,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "digestFrequency" "NotificationFrequency" NOT NULL DEFAULT 'WEEKLY',
    "channels" "NotificationChannel"[] DEFAULT ARRAY['IN_APP']::"NotificationChannel"[],
    "keepAiHistory" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "public_sources" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "documentationUrl" TEXT,
    "termsUrl" TEXT,
    "health" "IntegrationHealth" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "notes" TEXT,
    "lastCheckedAt" TIMESTAMPTZ(6),
    "lastSuccessAt" TIMESTAMPTZ(6),
    "lastChangeAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "public_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_documents" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "municipalityId" TEXT,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT,
    "publishedAt" TIMESTAMPTZ(6),
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "contentHash" TEXT NOT NULL,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',
    "storageKey" TEXT,
    "rawData" JSONB,

    CONSTRAINT "source_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "text" TEXT,
    "rawData" JSONB,
    "diffSummary" TEXT,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_chunks" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "tokenCount" INTEGER,
    "embedding" vector(1024),
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_jobs" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "intervalSeconds" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB,
    "lastRunAt" TIMESTAMPTZ(6),
    "nextRunAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "collection_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_runs" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'QUEUED',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "startedAt" TIMESTAMPTZ(6),
    "finishedAt" TIMESTAMPTZ(6),
    "durationMs" INTEGER,
    "itemsSeen" INTEGER NOT NULL DEFAULT 0,
    "itemsCreated" INTEGER NOT NULL DEFAULT 0,
    "itemsUpdated" INTEGER NOT NULL DEFAULT 0,
    "itemsSkipped" INTEGER NOT NULL DEFAULT 0,
    "pendingReview" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_logs" (
    "id" TEXT NOT NULL,
    "runId" TEXT,
    "agent" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "context" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "political_parties" (
    "id" TEXT NOT NULL,
    "acronym" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tseNumber" INTEGER,

    CONSTRAINT "political_parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "representatives" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "ballotName" TEXT NOT NULL,
    "photoUrl" TEXT,
    "photoSourceUrl" TEXT,
    "bio" TEXT,
    "bioSourceUrl" TEXT,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'EDITORIAL',
    "verifiedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "representatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "representative_terms" (
    "id" TEXT NOT NULL,
    "representativeId" TEXT NOT NULL,
    "office" "RepresentativeOffice" NOT NULL,
    "partyId" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "sourceUrl" TEXT NOT NULL,

    CONSTRAINT "representative_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "representative_contacts" (
    "id" TEXT NOT NULL,
    "representativeId" TEXT NOT NULL,
    "channel" "ContactChannel" NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "verifiedAt" TIMESTAMPTZ(6) NOT NULL,
    "isInstitutional" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "representative_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "representative_staff" (
    "userId" TEXT NOT NULL,
    "representativeId" TEXT NOT NULL,
    "isRepresentative" BOOLEAN NOT NULL DEFAULT false,
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMPTZ(6),

    CONSTRAINT "representative_staff_pkey" PRIMARY KEY ("userId","representativeId")
);

-- CreateTable
CREATE TABLE "legislative_sessions" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "externalId" TEXT,
    "kind" TEXT NOT NULL,
    "number" TEXT,
    "date" TIMESTAMPTZ(6) NOT NULL,
    "minutesUrl" TEXT,
    "agendaUrl" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legislative_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_attendances" (
    "sessionId" TEXT NOT NULL,
    "representativeId" TEXT NOT NULL,
    "present" BOOLEAN NOT NULL,
    "justification" TEXT,

    CONSTRAINT "session_attendances_pkey" PRIMARY KEY ("sessionId","representativeId")
);

-- CreateTable
CREATE TABLE "legislative_projects" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "fullTextUrl" TEXT,
    "filedAt" DATE,
    "stage" "BillStage" NOT NULL DEFAULT 'FILED',
    "topics" TEXT[],
    "affectsTaxes" BOOLEAN NOT NULL DEFAULT false,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',
    "rawData" JSONB,
    "publishedAt" TIMESTAMPTZ(6),
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "legislative_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legislative_project_authors" (
    "projectId" TEXT NOT NULL,
    "representativeId" TEXT,
    "authorName" TEXT NOT NULL,

    CONSTRAINT "legislative_project_authors_pkey" PRIMARY KEY ("projectId","authorName")
);

-- CreateTable
CREATE TABLE "legislative_documents" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "date" DATE,
    "documentId" TEXT,

    CONSTRAINT "legislative_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "amendments" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "summary" TEXT,
    "url" TEXT,
    "result" TEXT,

    CONSTRAINT "amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legislative_votes" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sessionId" TEXT,
    "representativeId" TEXT NOT NULL,
    "choice" "VoteChoice" NOT NULL,
    "roundLabel" TEXT,
    "justification" TEXT,
    "result" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "votedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "legislative_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "laws" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "projectId" TEXT,
    "kind" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "sanctionedAt" DATE,
    "publishedAt" DATE,
    "effectiveFrom" DATE,
    "revokedAt" DATE,
    "officialUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',

    CONSTRAINT "laws_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decrees" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "publishedAt" DATE,
    "officialUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',

    CONSTRAINT "decrees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "government_commitments" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "representativeId" TEXT,
    "description" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "announcedAt" DATE,
    "statedDeadline" TEXT,
    "plannedCost" DECIMAL(18,2),
    "actualCost" DECIMAL(18,2),
    "status" "CommitmentStatus" NOT NULL DEFAULT 'INSUFFICIENT_INFO',
    "evidence" JSONB,
    "editorial" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicators" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" DECIMAL(20,2) NOT NULL,
    "unit" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "sourceId" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "methodology" TEXT NOT NULL,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL,
    "status" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',

    CONSTRAINT "indicators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "lawReference" TEXT,
    "totalRevenue" DECIMAL(18,2),
    "totalExpense" DECIMAL(18,2),
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revenues" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "month" INTEGER,
    "code" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT,
    "stage" "BudgetStage" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "isConsolidatedTotal" BOOLEAN NOT NULL DEFAULT false,
    "isIntraBudget" BOOLEAN NOT NULL DEFAULT false,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawData" JSONB,

    CONSTRAINT "revenues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "month" INTEGER,
    "agency" TEXT,
    "function" TEXT,
    "subfunction" TEXT,
    "program" TEXT,
    "economicCategory" TEXT,
    "fundingSource" TEXT,
    "supplierId" TEXT,
    "description" TEXT,
    "stage" "BudgetStage" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "isConsolidatedTotal" BOOLEAN NOT NULL DEFAULT false,
    "isIntraBudget" BOOLEAN NOT NULL DEFAULT false,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawData" JSONB,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_rules" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "tax" "TaxKind" NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "parameters" JSONB NOT NULL,
    "legalBasis" TEXT NOT NULL,
    "legalBasisUrl" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "status" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_simulations" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "inputs" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "hypothetical" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_simulations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurements" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "processNumber" TEXT,
    "modality" "ProcurementModality" NOT NULL,
    "object" TEXT NOT NULL,
    "agency" TEXT,
    "estimatedValue" DECIMAL(18,2),
    "awardedValue" DECIMAL(18,2),
    "status" TEXT,
    "publishedAt" TIMESTAMPTZ(6),
    "openingAt" TIMESTAMPTZ(6),
    "participants" INTEGER,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "editorial" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',
    "rawData" JSONB,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "procurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurement_items" (
    "id" TEXT NOT NULL,
    "procurementId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(18,4),
    "unit" TEXT,
    "estimatedUnit" DECIMAL(18,4),
    "awardedUnit" DECIMAL(18,4),
    "winnerId" TEXT,

    CONSTRAINT "procurement_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contracts" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "procurementId" TEXT,
    "supplierId" TEXT,
    "object" TEXT NOT NULL,
    "agency" TEXT,
    "value" DECIMAL(18,2) NOT NULL,
    "signedAt" DATE,
    "startsAt" DATE,
    "endsAt" DATE,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "editorial" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',
    "rawData" JSONB,
    "collectedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_amendments" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "valueDelta" DECIMAL(18,2),
    "newEndsAt" DATE,
    "signedAt" DATE,
    "sourceUrl" TEXT NOT NULL,

    CONSTRAINT "contract_amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "contractId" TEXT,
    "supplierId" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "paidAt" DATE NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_works" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "neighborhoodId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "agency" TEXT,
    "contractId" TEXT,
    "location" geometry(Point, 4326),
    "plannedValue" DECIMAL(18,2),
    "startedAt" DATE,
    "deadline" DATE,
    "executionStatus" "CommitmentStatus" NOT NULL DEFAULT 'INSUFFICIENT_INFO',
    "photos" JSONB,
    "sourceUrl" TEXT NOT NULL,
    "editorial" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "public_works_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_reports" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "neighborhoodId" TEXT,
    "category" "ReportCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "location" geometry(Point, 4326),
    "photoKey" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'UNDER_MODERATION',
    "forwardedTo" TEXT,
    "forwardedAt" TIMESTAMPTZ(6),
    "duplicateOfId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "citizen_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_supports" (
    "reportId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_supports_pkey" PRIMARY KEY ("reportId","userId")
);

-- CreateTable
CREATE TABLE "citizen_ideas" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "problem" TEXT NOT NULL,
    "justification" TEXT,
    "proposal" TEXT NOT NULL,
    "beneficiaries" TEXT,
    "estimatedCosts" TEXT,
    "competence" TEXT,
    "references" TEXT,
    "category" TEXT NOT NULL,
    "status" "IdeaStatus" NOT NULL DEFAULT 'DISCUSSION',
    "moderation" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "citizen_ideas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idea_supports" (
    "ideaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idea_supports_pkey" PRIMARY KEY ("ideaId","userId")
);

-- CreateTable
CREATE TABLE "public_consultations" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "opensAt" TIMESTAMPTZ(6) NOT NULL,
    "closesAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_votes" (
    "consultationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "option" "ConsultationOption" NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consultation_votes_pkey" PRIMARY KEY ("consultationId","userId")
);

-- CreateTable
CREATE TABLE "citizen_questions" (
    "id" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "representativeId" TEXT,
    "agencyName" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "relatedProjectId" TEXT,
    "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC',
    "status" "QuestionStatus" NOT NULL DEFAULT 'CREATED',
    "deliveredAt" TIMESTAMPTZ(6),
    "deliveryChannel" TEXT,
    "answeredAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "citizen_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_supports" (
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_supports_pkey" PRIMARY KEY ("questionId","userId")
);

-- CreateTable
CREATE TABLE "representative_responses" (
    "id" TEXT NOT NULL,
    "questionId" TEXT,
    "representativeId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'answer',
    "body" TEXT NOT NULL,
    "attachments" JSONB,
    "moderation" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "representative_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "parentId" TEXT,
    "body" TEXT NOT NULL,
    "moderation" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMPTZ(6),
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "userId" TEXT NOT NULL,
    "targetType" "FollowTarget" NOT NULL,
    "targetId" TEXT NOT NULL,
    "frequency" "NotificationFrequency" NOT NULL DEFAULT 'IMMEDIATE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("userId","targetType","targetId")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "url" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "readAt" TIMESTAMPTZ(6),
    "sentAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_events" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "type" "FeedEventType" NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "topics" TEXT[],
    "neighborhood" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "status" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "origin" "DataOrigin" NOT NULL DEFAULT 'AUTOMATED',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_articles" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(6) NOT NULL,
    "status" "EditorialStatus" NOT NULL DEFAULT 'AWAITING_REVIEW',
    "aiGenerated" BOOLEAN NOT NULL DEFAULT false,
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_queue" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "flags" TEXT[],
    "status" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewerId" TEXT,
    "decidedAt" TIMESTAMPTZ(6),
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "correction_requests" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT,
    "requesterEmail" TEXT,
    "targetUrl" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "status" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "resolution" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ(6),

    CONSTRAINT "correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ipHash" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_events" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "userId" TEXT,
    "ipHash" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "security_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "municipalities_ibgeCode_key" ON "municipalities"("ibgeCode");

-- CreateIndex
CREATE UNIQUE INDEX "municipalities_slug_key" ON "municipalities"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "neighborhoods_municipalityId_slug_key" ON "neighborhoods"("municipalityId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "accounts_userId_idx" ON "accounts"("userId");

-- CreateIndex
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

-- CreateIndex
CREATE INDEX "two_factors_userId_idx" ON "two_factors"("userId");

-- CreateIndex
CREATE INDEX "passkeys_userId_idx" ON "passkeys"("userId");

-- CreateIndex
CREATE INDEX "passkeys_credentialID_idx" ON "passkeys"("credentialID");

-- CreateIndex
CREATE UNIQUE INDEX "public_sources_slug_key" ON "public_sources"("slug");

-- CreateIndex
CREATE INDEX "source_documents_status_idx" ON "source_documents"("status");

-- CreateIndex
CREATE INDEX "source_documents_publishedAt_idx" ON "source_documents"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "source_documents_sourceId_externalId_key" ON "source_documents"("sourceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_documentId_version_key" ON "document_versions"("documentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "document_chunks_documentId_version_ordinal_key" ON "document_chunks"("documentId", "version", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "collection_jobs_sourceId_name_key" ON "collection_jobs"("sourceId", "name");

-- CreateIndex
CREATE INDEX "collection_runs_jobId_createdAt_idx" ON "collection_runs"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "agent_logs_agent_createdAt_idx" ON "agent_logs"("agent", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "political_parties_acronym_key" ON "political_parties"("acronym");

-- CreateIndex
CREATE UNIQUE INDEX "political_parties_tseNumber_key" ON "political_parties"("tseNumber");

-- CreateIndex
CREATE UNIQUE INDEX "representatives_municipalityId_slug_key" ON "representatives"("municipalityId", "slug");

-- CreateIndex
CREATE INDEX "representative_terms_office_isActive_idx" ON "representative_terms"("office", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "representative_contacts_representativeId_channel_value_key" ON "representative_contacts"("representativeId", "channel", "value");

-- CreateIndex
CREATE INDEX "legislative_sessions_date_idx" ON "legislative_sessions"("date");

-- CreateIndex
CREATE UNIQUE INDEX "legislative_sessions_municipalityId_externalId_key" ON "legislative_sessions"("municipalityId", "externalId");

-- CreateIndex
CREATE INDEX "legislative_projects_stage_idx" ON "legislative_projects"("stage");

-- CreateIndex
CREATE UNIQUE INDEX "legislative_projects_municipalityId_kind_number_year_key" ON "legislative_projects"("municipalityId", "kind", "number", "year");

-- CreateIndex
CREATE UNIQUE INDEX "legislative_projects_municipalityId_externalId_key" ON "legislative_projects"("municipalityId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "amendments_projectId_number_key" ON "amendments"("projectId", "number");

-- CreateIndex
CREATE INDEX "legislative_votes_representativeId_votedAt_idx" ON "legislative_votes"("representativeId", "votedAt");

-- CreateIndex
CREATE UNIQUE INDEX "legislative_votes_projectId_representativeId_votedAt_roundL_key" ON "legislative_votes"("projectId", "representativeId", "votedAt", "roundLabel");

-- CreateIndex
CREATE UNIQUE INDEX "laws_projectId_key" ON "laws"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "laws_municipalityId_kind_number_year_key" ON "laws"("municipalityId", "kind", "number", "year");

-- CreateIndex
CREATE UNIQUE INDEX "decrees_municipalityId_number_year_key" ON "decrees"("municipalityId", "number", "year");

-- CreateIndex
CREATE UNIQUE INDEX "indicators_municipalityId_key_periodStart_periodEnd_key" ON "indicators"("municipalityId", "key", "periodStart", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_municipalityId_fiscalYear_key" ON "budgets"("municipalityId", "fiscalYear");

-- CreateIndex
CREATE INDEX "revenues_municipalityId_fiscalYear_month_idx" ON "revenues"("municipalityId", "fiscalYear", "month");

-- CreateIndex
CREATE UNIQUE INDEX "revenues_sourceId_externalId_stage_key" ON "revenues"("sourceId", "externalId", "stage");

-- CreateIndex
CREATE INDEX "expenses_municipalityId_fiscalYear_month_idx" ON "expenses"("municipalityId", "fiscalYear", "month");

-- CreateIndex
CREATE INDEX "expenses_supplierId_idx" ON "expenses"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_sourceId_externalId_stage_key" ON "expenses"("sourceId", "externalId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "tax_rules_municipalityId_tax_fiscalYear_version_key" ON "tax_rules"("municipalityId", "tax", "fiscalYear", "version");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_document_key" ON "suppliers"("document");

-- CreateIndex
CREATE INDEX "procurements_municipalityId_publishedAt_idx" ON "procurements"("municipalityId", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "procurements_sourceId_externalId_key" ON "procurements"("sourceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_items_procurementId_number_key" ON "procurement_items"("procurementId", "number");

-- CreateIndex
CREATE INDEX "contracts_supplierId_idx" ON "contracts"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_sourceId_externalId_key" ON "contracts"("sourceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_amendments_contractId_number_key" ON "contract_amendments"("contractId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_sourceId_externalId_key" ON "payments"("sourceId", "externalId");

-- CreateIndex
CREATE INDEX "citizen_reports_municipalityId_status_idx" ON "citizen_reports"("municipalityId", "status");

-- CreateIndex
CREATE INDEX "citizen_ideas_municipalityId_status_idx" ON "citizen_ideas"("municipalityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_questions_protocol_key" ON "citizen_questions"("protocol");

-- CreateIndex
CREATE INDEX "citizen_questions_municipalityId_status_idx" ON "citizen_questions"("municipalityId", "status");

-- CreateIndex
CREATE INDEX "comments_targetType_targetId_createdAt_idx" ON "comments"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "follows_targetType_targetId_idx" ON "follows"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "notifications_userId_readAt_idx" ON "notifications"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_userId_channel_dedupeKey_key" ON "notifications"("userId", "channel", "dedupeKey");

-- CreateIndex
CREATE INDEX "feed_events_municipalityId_occurredAt_idx" ON "feed_events"("municipalityId", "occurredAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "feed_events_entityType_entityId_type_key" ON "feed_events"("entityType", "entityId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_municipalityId_slug_key" ON "news_articles"("municipalityId", "slug");

-- CreateIndex
CREATE INDEX "moderation_queue_status_createdAt_idx" ON "moderation_queue"("status", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "security_events_kind_createdAt_idx" ON "security_events"("kind", "createdAt");

-- AddForeignKey
ALTER TABLE "neighborhoods" ADD CONSTRAINT "neighborhoods_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "two_factors" ADD CONSTRAINT "two_factors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_roleKey_fkey" FOREIGN KEY ("roleKey") REFERENCES "roles"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permissionKey_fkey" FOREIGN KEY ("permissionKey") REFERENCES "permissions"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_roleKey_fkey" FOREIGN KEY ("roleKey") REFERENCES "roles"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_sources" ADD CONSTRAINT "public_sources_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_documents" ADD CONSTRAINT "source_documents_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "source_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "source_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_jobs" ADD CONSTRAINT "collection_jobs_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_runs" ADD CONSTRAINT "collection_runs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "collection_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_logs" ADD CONSTRAINT "agent_logs_runId_fkey" FOREIGN KEY ("runId") REFERENCES "collection_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representatives" ADD CONSTRAINT "representatives_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_terms" ADD CONSTRAINT "representative_terms_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_terms" ADD CONSTRAINT "representative_terms_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "political_parties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_contacts" ADD CONSTRAINT "representative_contacts_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_staff" ADD CONSTRAINT "representative_staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_staff" ADD CONSTRAINT "representative_staff_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_attendances" ADD CONSTRAINT "session_attendances_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "legislative_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_projects" ADD CONSTRAINT "legislative_projects_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_project_authors" ADD CONSTRAINT "legislative_project_authors_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_project_authors" ADD CONSTRAINT "legislative_project_authors_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_documents" ADD CONSTRAINT "legislative_documents_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "amendments" ADD CONSTRAINT "amendments_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_votes" ADD CONSTRAINT "legislative_votes_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_votes" ADD CONSTRAINT "legislative_votes_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "legislative_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legislative_votes" ADD CONSTRAINT "legislative_votes_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "laws" ADD CONSTRAINT "laws_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_commitments" ADD CONSTRAINT "government_commitments_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indicators" ADD CONSTRAINT "indicators_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_simulations" ADD CONSTRAINT "tax_simulations_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "tax_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "procurements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "procurements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_works" ADD CONSTRAINT "public_works_neighborhoodId_fkey" FOREIGN KEY ("neighborhoodId") REFERENCES "neighborhoods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_works" ADD CONSTRAINT "public_works_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_neighborhoodId_fkey" FOREIGN KEY ("neighborhoodId") REFERENCES "neighborhoods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_supports" ADD CONSTRAINT "report_supports_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "citizen_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_supports" ADD CONSTRAINT "report_supports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_ideas" ADD CONSTRAINT "citizen_ideas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_supports" ADD CONSTRAINT "idea_supports_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "citizen_ideas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_supports" ADD CONSTRAINT "idea_supports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_consultations" ADD CONSTRAINT "public_consultations_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "legislative_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_votes" ADD CONSTRAINT "consultation_votes_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "public_consultations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_votes" ADD CONSTRAINT "consultation_votes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_questions" ADD CONSTRAINT "citizen_questions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_questions" ADD CONSTRAINT "citizen_questions_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_supports" ADD CONSTRAINT "question_supports_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "citizen_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_supports" ADD CONSTRAINT "question_supports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_responses" ADD CONSTRAINT "representative_responses_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "citizen_questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "representative_responses" ADD CONSTRAINT "representative_responses_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "representatives"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_events" ADD CONSTRAINT "feed_events_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
