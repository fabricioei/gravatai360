-- Meu Bairro, Minha Voz (base): protocolo, categorias administráveis, várias fotos, anonimato público e
-- linha do tempo. Só acrescenta colunas e tabelas; os registros existentes são preservados e completados.

-- AlterTable
ALTER TABLE "citizen_reports" ADD COLUMN     "anonymous" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "firstResponseAt" TIMESTAMPTZ(6),
ADD COLUMN     "protocol" TEXT,
ADD COLUMN     "reopenCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "resolvedAt" TIMESTAMPTZ(6),
ADD COLUMN     "title" TEXT,
ADD COLUMN     "validatedAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "report_categories" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "sector" TEXT,
    "legacyCategory" "ReportCategory" NOT NULL DEFAULT 'OTHER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "report_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_media" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PHOTO',
    "key" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'REPORT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_events" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actorUserId" TEXT,
    "representativeId" TEXT,
    "body" TEXT,
    "externalProtocol" TEXT,
    "expectedAt" TIMESTAMPTZ(6),
    "target" TEXT,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "approximateDate" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_protocol_counters" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "report_protocol_counters_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_categories_slug_key" ON "report_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "report_media_key_key" ON "report_media"("key");

-- CreateIndex
CREATE INDEX "report_media_reportId_sortOrder_idx" ON "report_media"("reportId", "sortOrder");

-- CreateIndex
CREATE INDEX "report_events_reportId_createdAt_idx" ON "report_events"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "report_events_type_createdAt_idx" ON "report_events"("type", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_reports_protocol_key" ON "citizen_reports"("protocol");

-- CreateIndex
CREATE INDEX "citizen_reports_categoryId_idx" ON "citizen_reports"("categoryId");

-- CreateIndex
CREATE INDEX "citizen_reports_neighborhoodId_idx" ON "citizen_reports"("neighborhoodId");

-- CreateIndex
CREATE INDEX "citizen_reports_createdAt_idx" ON "citizen_reports"("createdAt");

-- AddForeignKey
ALTER TABLE "citizen_reports" ADD CONSTRAINT "citizen_reports_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "report_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_media" ADD CONSTRAINT "report_media_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "citizen_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "citizen_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------------------------------
-- Categorias iniciais (configuração, não dados de ocorrência). O setor responsável fica em branco até a
-- equipe preencher no painel com o órgão oficial conferido.
-- ---------------------------------------------------------------------------------------------------
INSERT INTO "report_categories" ("id", "slug", "name", "icon", "color", "legacyCategory", "sortOrder", "updatedAt") VALUES
  ('rc_buracos',      'buracos-nas-ruas',          'Buracos nas ruas',            'CircleDot',     '#B45309', 'POTHOLE',       10, now()),
  ('rc_pavimentacao', 'pavimentacao',              'Pavimentação',                'Route',         '#92400E', 'POTHOLE',       20, now()),
  ('rc_iluminacao',   'iluminacao-publica',        'Iluminação pública',          'Lightbulb',     '#A16207', 'LIGHTING',      30, now()),
  ('rc_esgoto',       'esgoto',                    'Esgoto',                      'Droplets',      '#57534E', 'OTHER',         40, now()),
  ('rc_alagamentos',  'alagamentos',               'Alagamentos',                 'Waves',         '#1D4ED8', 'FLOODING',      50, now()),
  ('rc_lixo',         'lixo-e-descarte-irregular', 'Lixo e descarte irregular',   'Trash2',        '#047857', 'WASTE',         60, now()),
  ('rc_calcadas',     'calcadas-e-acessibilidade', 'Calçadas e acessibilidade',   'Accessibility', '#6D28D9', 'ACCESSIBILITY', 70, now()),
  ('rc_transporte',   'transporte-publico',        'Transporte público',          'Bus',           '#0E7490', 'OTHER',         80, now()),
  ('rc_sinalizacao',  'sinalizacao',               'Sinalização',                 'Signpost',      '#BE123C', 'SIGNAGE',       90, now()),
  ('rc_pracas',       'pracas-e-parques',          'Praças e parques',            'Trees',         '#15803D', 'OTHER',        100, now()),
  ('rc_ambiente',     'meio-ambiente',             'Meio ambiente',               'Leaf',          '#4D7C0F', 'OTHER',        110, now()),
  ('rc_saude',        'saude-publica',             'Saúde pública',               'HeartPulse',    '#B91C1C', 'OTHER',        120, now()),
  ('rc_obras',        'obras-abandonadas',         'Obras abandonadas',           'Construction',  '#C2410C', 'OTHER',        130, now()),
  ('rc_outros',       'outros-problemas',          'Outros problemas',            'CircleHelp',    '#475569', 'OTHER',        140, now())
ON CONFLICT ("slug") DO NOTHING;

-- Registros antigos ganham a categoria equivalente.
UPDATE "citizen_reports" r SET "categoryId" = CASE r."category"
    WHEN 'POTHOLE' THEN 'rc_buracos'
    WHEN 'LIGHTING' THEN 'rc_iluminacao'
    WHEN 'FLOODING' THEN 'rc_alagamentos'
    WHEN 'WASTE' THEN 'rc_lixo'
    WHEN 'SIGNAGE' THEN 'rc_sinalizacao'
    WHEN 'ACCESSIBILITY' THEN 'rc_calcadas'
    ELSE 'rc_outros' END
  WHERE r."categoryId" IS NULL;

-- Protocolo para registros antigos, na ordem de criação, por ano (fuso de Brasília).
WITH numbered AS (
  SELECT id,
         extract(year FROM "createdAt" AT TIME ZONE 'America/Sao_Paulo')::int AS y,
         row_number() OVER (PARTITION BY extract(year FROM "createdAt" AT TIME ZONE 'America/Sao_Paulo')
                            ORDER BY "createdAt", id) AS n
  FROM "citizen_reports" WHERE "protocol" IS NULL
)
UPDATE "citizen_reports" r SET "protocol" = 'G360-' || numbered.y || '-' || lpad(numbered.n::text, 6, '0')
  FROM numbered WHERE numbered.id = r.id;
INSERT INTO "report_protocol_counters" ("year", "last")
  SELECT split_part("protocol", '-', 2)::int, max(split_part("protocol", '-', 3)::int)
  FROM "citizen_reports" WHERE "protocol" IS NOT NULL GROUP BY 1
ON CONFLICT ("year") DO UPDATE SET "last" = GREATEST("report_protocol_counters"."last", EXCLUDED."last");

-- Data de validação: a decisão da moderação, quando existe.
UPDATE "citizen_reports" r SET "validatedAt" = m."decidedAt"
  FROM (SELECT "targetId", min("decidedAt") AS "decidedAt" FROM "moderation_queue"
        WHERE "targetType" = 'report' AND status = 'APPROVED' GROUP BY 1) m
  WHERE m."targetId" = r.id AND r."validatedAt" IS NULL;

-- Foto antiga vira a primeira foto da galeria.
INSERT INTO "report_media" ("id", "reportId", "kind", "key", "phase", "sortOrder", "uploadedBy")
  SELECT 'rm_' || r.id, r.id, 'PHOTO', r."photoKey", 'REPORT', 0, r."userId"
  FROM "citizen_reports" r WHERE r."photoKey" IS NOT NULL
ON CONFLICT ("key") DO NOTHING;

-- Linha do tempo reconstruída só com datas conhecidas. Etapas sem data registrada entram com a data da
-- última atualização e marcadas como aproximadas (a página mostra isso).
INSERT INTO "report_events" ("id", "reportId", "type", "actorUserId", "createdAt")
  SELECT 're_c_' || id, id, 'CREATED', "userId", "createdAt" FROM "citizen_reports";
INSERT INTO "report_events" ("id", "reportId", "type", "createdAt")
  SELECT 're_v_' || id, id, 'VALIDATED', "validatedAt" FROM "citizen_reports" WHERE "validatedAt" IS NOT NULL;
INSERT INTO "report_events" ("id", "reportId", "type", "target", "createdAt")
  SELECT 're_f_' || id, id, 'FORWARDED', "forwardedTo", "forwardedAt" FROM "citizen_reports"
  WHERE "forwardedAt" IS NOT NULL;
INSERT INTO "report_events" ("id", "reportId", "type", "approximateDate", "createdAt")
  SELECT 're_a_' || id, id,
         CASE status WHEN 'ACKNOWLEDGED' THEN 'AGENCY_ACKNOWLEDGED' WHEN 'RESOLVED' THEN 'SOLUTION_CONFIRMED' ELSE 'DUPLICATE' END,
         true, "updatedAt"
  FROM "citizen_reports" WHERE status IN ('ACKNOWLEDGED', 'RESOLVED', 'DUPLICATE');
UPDATE "citizen_reports" SET "firstResponseAt" = "updatedAt" WHERE status = 'ACKNOWLEDGED' AND "firstResponseAt" IS NULL;
UPDATE "citizen_reports" SET "resolvedAt" = "updatedAt" WHERE status = 'RESOLVED' AND "resolvedAt" IS NULL;
