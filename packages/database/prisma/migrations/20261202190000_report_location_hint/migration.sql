-- Ponto de referência dos problemas urbanos (o índice espacial já existe: citizen_reports_location_gix).
ALTER TABLE "citizen_reports" ADD COLUMN "locationHint" TEXT;
