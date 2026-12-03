-- Meu Bairro, Minha Voz: novas etapas da ocorrência (não destrutivo; migração separada porque um valor
-- novo de enum não pode ser usado na mesma transação em que é criado).
ALTER TYPE "ReportStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';
ALTER TYPE "ReportStatus" ADD VALUE IF NOT EXISTS 'SOLUTION_REPORTED';
ALTER TYPE "ReportStatus" ADD VALUE IF NOT EXISTS 'REOPENED';
