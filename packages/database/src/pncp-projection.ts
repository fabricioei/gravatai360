/**
 * Projeção dos documentos coletados do PNCP para as tabelas de consulta
 * (procurements, contracts, suppliers). Idempotente: o mesmo conteúdo não gera escrita;
 * conteúdo alterado na origem atualiza o registro e incrementa a versão da contratação.
 *
 * Os dados vêm de fonte oficial estruturada e passam por verificações automáticas antes de
 * ficarem "VALIDATED" (município confere, identificador presente, valores não negativos).
 * Nenhum dado de pessoa física é guardado completo: o CPF já chega mascarado do coletor.
 */
import { modalityFromPncp, type PncpContratacao, type PncpContrato } from "@g360/collectors";
import { contentHash } from "@g360/shared";
import type { Prisma, PrismaClient } from "./generated/prisma/client";

/** "duplicate": a mesma licitação já veio de outra fonte (ex.: LicitaCon e PNCP). */
export type ProjectionOutcome = "created" | "updated" | "unchanged" | "skipped" | "duplicate";

export interface ProjectionInput {
  municipalityId: string;
  sourceId: string;
  externalId: string;
  url: string;
  data: unknown;
}

export interface ProjectionResult {
  outcome: ProjectionOutcome;
  issue?: string;
}

type Db = Pick<PrismaClient, "procurement" | "contract" | "supplier">;

/** Data e hora sem fuso no PNCP são de Brasília. */
export function pncpInstant(s: string | null | undefined): Date | null {
  if (!s) return null;
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const iso = s.length === 10 ? `${s}T12:00:00-03:00` : hasZone ? s : `${s}-03:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Colunas DATE: só a parte AAAA-MM-DD, em UTC. */
export function pncpDay(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  return new Date(`${s.slice(0, 10)}T00:00:00Z`);
}

function money(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function agencyName(c: PncpContratacao | PncpContrato) {
  return (
    c.unidadeOrgao?.nomeUnidade ??
    c.orgaoEntidade?.razaosocial ??
    c.orgaoEntidade?.razaoSocial ??
    null
  );
}

export async function projectPncpDocument(
  db: Db,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  if (input.externalId.startsWith("contratacao:")) return projectContratacao(db, input);
  if (input.externalId.startsWith("contrato:")) return projectContrato(db, input);
  return { outcome: "skipped", issue: `Documento PNCP desconhecido: ${input.externalId}` };
}

async function projectContratacao(db: Db, input: ProjectionInput): Promise<ProjectionResult> {
  const c = input.data as PncpContratacao;
  const estimated = money(c.valorTotalEstimado);
  const awarded = money(c.valorTotalHomologado);
  if (!c.numeroControlePNCP) return { outcome: "skipped", issue: "Sem numeroControlePNCP." };
  if ((estimated ?? 0) < 0 || (awarded ?? 0) < 0) {
    return { outcome: "skipped", issue: `Valor negativo em ${c.numeroControlePNCP}.` };
  }
  const hash = contentHash(c);
  const where = {
    sourceId_externalId: { sourceId: input.sourceId, externalId: c.numeroControlePNCP },
  };
  const existing = await db.procurement.findUnique({
    where,
    select: { id: true, contentHash: true, version: true },
  });
  if (existing?.contentHash === hash) return { outcome: "unchanged" };
  const fields = {
    processNumber: c.processo ?? null,
    modality: modalityFromPncp(c.modalidadeId),
    object: c.objetoCompra?.trim() || "(objeto não informado na fonte)",
    agency: agencyName(c),
    estimatedValue: estimated,
    awardedValue: awarded,
    status: c.situacaoCompraNome ?? null,
    publishedAt: pncpInstant(c.dataPublicacaoPncp),
    openingAt: pncpInstant(c.dataAberturaProposta),
    sourceUrl: input.url,
    contentHash: hash,
    editorial: "VALIDATED" as const,
    origin: "AUTOMATED" as const,
    rawData: c as unknown as Prisma.InputJsonValue,
    collectedAt: new Date(),
  };
  if (!existing) {
    await db.procurement.create({
      data: {
        municipalityId: input.municipalityId,
        sourceId: input.sourceId,
        externalId: c.numeroControlePNCP,
        ...fields,
      },
    });
    return { outcome: "created" };
  }
  await db.procurement.update({
    where: { id: existing.id },
    data: { ...fields, version: existing.version + 1 },
  });
  return { outcome: "updated" };
}

/** Chave do fornecedor: CNPJ; para pessoa física, CPF mascarado + nome (nunca o CPF completo). */
export function supplierKey(ni: string | null | undefined, name: string | null | undefined) {
  if (!ni) return null;
  if (ni.includes("*")) return `${ni} ${(name ?? "").trim().toUpperCase()}`.trim();
  const digits = ni.replace(/\D/g, "");
  if (digits.length === 11) return null; // CPF sem máscara nunca é gravado
  return digits || ni;
}

async function projectContrato(db: Db, input: ProjectionInput): Promise<ProjectionResult> {
  const c = input.data as PncpContrato;
  if (!c.numeroControlePNCP) return { outcome: "skipped", issue: "Sem numeroControlePNCP." };
  const value = money(c.valorGlobal) ?? money(c.valorInicial);
  if (value === null) {
    return { outcome: "skipped", issue: `Contrato ${c.numeroControlePNCP} sem valor na fonte.` };
  }
  if (value < 0) return { outcome: "skipped", issue: `Valor negativo em ${c.numeroControlePNCP}.` };
  const hash = contentHash(c);
  const where = {
    sourceId_externalId: { sourceId: input.sourceId, externalId: c.numeroControlePNCP },
  };
  const existing = await db.contract.findUnique({ where, select: { id: true, contentHash: true } });
  if (existing?.contentHash === hash) return { outcome: "unchanged" };

  const key = supplierKey(c.niFornecedor, c.nomeRazaoSocialFornecedor);
  const supplier = key
    ? await db.supplier.upsert({
        where: { document: key },
        update: { name: c.nomeRazaoSocialFornecedor?.trim() || key },
        create: {
          document: key,
          name: c.nomeRazaoSocialFornecedor?.trim() || key,
          sourceUrl: input.url,
        },
        select: { id: true },
      })
    : null;
  const procurement = c.numeroControlePNCPCompra
    ? await db.procurement.findUnique({
        where: {
          sourceId_externalId: { sourceId: input.sourceId, externalId: c.numeroControlePNCPCompra },
        },
        select: { id: true },
      })
    : null;
  const fields = {
    number: c.numeroContratoEmpenho?.trim() || c.numeroControlePNCP,
    procurementId: procurement?.id ?? null,
    supplierId: supplier?.id ?? null,
    object: c.objetoContrato?.trim() || "(objeto não informado na fonte)",
    agency: agencyName(c),
    value,
    signedAt: pncpDay(c.dataAssinatura),
    startsAt: pncpDay(c.dataVigenciaInicio),
    endsAt: pncpDay(c.dataVigenciaFim),
    sourceUrl: input.url,
    contentHash: hash,
    editorial: "VALIDATED" as const,
    origin: "AUTOMATED" as const,
    rawData: c as unknown as Prisma.InputJsonValue,
    collectedAt: new Date(),
  };
  if (!existing) {
    await db.contract.create({
      data: {
        municipalityId: input.municipalityId,
        sourceId: input.sourceId,
        externalId: c.numeroControlePNCP,
        ...fields,
      },
    });
    return { outcome: "created" };
  }
  await db.contract.update({ where: { id: existing.id }, data: fields });
  return { outcome: "updated" };
}

/** CNPJs dos órgãos que publicaram contratações do município (para consultar contratos). */
export async function knownAgencyCnpjs(
  db: Pick<PrismaClient, "$queryRaw">,
  municipalityId: string,
): Promise<string[]> {
  const rows = await db.$queryRaw<{ cnpj: string }[]>`
    SELECT DISTINCT "rawData"->'orgaoEntidade'->>'cnpj' AS cnpj
    FROM procurements
    WHERE "municipalityId" = ${municipalityId}
      AND "rawData"->'orgaoEntidade'->>'cnpj' IS NOT NULL
    ORDER BY 1`;
  return rows.map((r) => r.cnpj.replace(/\D/g, "")).filter((c) => c.length === 14);
}
