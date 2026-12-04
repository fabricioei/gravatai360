-- Processo que abriu a execução (worker ou linha de comando); ver closeOrphanRuns.
ALTER TABLE "collection_runs" ADD COLUMN "runner" TEXT;
