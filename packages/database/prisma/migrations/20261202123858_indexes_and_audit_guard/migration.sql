-- Índices espaciais (PostGIS)
CREATE INDEX IF NOT EXISTS "neighborhoods_boundary_gix" ON "neighborhoods" USING GIST ("boundary");
CREATE INDEX IF NOT EXISTS "public_works_location_gix" ON "public_works" USING GIST ("location");
CREATE INDEX IF NOT EXISTS "citizen_reports_location_gix" ON "citizen_reports" USING GIST ("location");

-- Busca semântica (pgvector, distância de cosseno)
CREATE INDEX IF NOT EXISTS "document_chunks_embedding_hnsw" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops);

-- Busca textual em português (sem acento) para ementas e trechos de documentos
CREATE INDEX IF NOT EXISTS "legislative_projects_summary_trgm" ON "legislative_projects" USING GIN ("summary" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "document_chunks_text_fts" ON "document_chunks" USING GIN (to_tsvector('portuguese', "text"));

-- Trilha de auditoria imutável: proíbe UPDATE/DELETE em audit_logs.
CREATE OR REPLACE FUNCTION g360_forbid_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs é somente inserção (append-only)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_logs_immutable ON "audit_logs";
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION g360_forbid_audit_mutation();

-- Valores monetários não negativos onde aplicável
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_value_nonneg" CHECK ("value" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_nonneg" CHECK ("amount" >= 0);
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_font_scale" CHECK ("fontScale" BETWEEN 100 AND 150);
