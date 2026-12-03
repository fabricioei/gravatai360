/**
 * Projeção das licitações do LicitaCon (TCE-RS) para a tabela procurements.
 * Idempotente pelo hash. Quando a mesma licitação já veio do PNCP (mesmo número de processo e ano,
 * mesma modalidade), não cria outra: conta como duplicata e mantém a do PNCP.
 * CPF chega mascarado do coletor; nada de pessoa física é guardado completo.
 */
import type { LicitaconContrato, LicitaconLicitacao } from "@g360/collectors";
import { contentHash } from "@g360/shared";
import type { Prisma, PrismaClient } from "./generated/prisma/client";
import { supplierKey, type ProjectionInput, type ProjectionResult } from "./pncp-projection";
import { syncProcurementItems } from "./price-projection";

type Modality =
  | "PREGAO"
  | "CONCORRENCIA"
  | "CONCURSO"
  | "LEILAO"
  | "DISPENSA"
  | "INEXIGIBILIDADE"
  | "CREDENCIAMENTO"
  | "ATA_REGISTRO_PRECOS"
  | "OTHER";

/** Códigos de CD_TIPO_MODALIDADE do leiaute LicitaCon 1.4. */
export const LICITACON_MODALITY: Record<string, { modality: Modality; label: string }> = {
  PRE: { modality: "PREGAO", label: "Pregão Eletrônico" },
  PRP: { modality: "PREGAO", label: "Pregão Presencial" },
  PCE: { modality: "PREGAO", label: "Pregão Lei 14.133 Eletrônico" },
  PCP: { modality: "PREGAO", label: "Pregão Lei 14.133 Presencial" },
  CNC: { modality: "CONCORRENCIA", label: "Concorrência" },
  CCE: { modality: "CONCORRENCIA", label: "Concorrência Lei 14.133 Eletrônica" },
  CCP: { modality: "CONCORRENCIA", label: "Concorrência Lei 14.133 Presencial" },
  CNS: { modality: "CONCURSO", label: "Concurso" },
  LEI: { modality: "LEILAO", label: "Leilão Presencial" },
  LEE: { modality: "LEILAO", label: "Leilão Eletrônico" },
  PRD: { modality: "DISPENSA", label: "Processo de Dispensa" },
  PDE: { modality: "DISPENSA", label: "Processo de Dispensa Eletrônica" },
  PRI: { modality: "INEXIGIBILIDADE", label: "Processo de Inexigibilidade" },
  RPO: { modality: "ATA_REGISTRO_PRECOS", label: "Adesão à Ata de Registro de Preços" },
  CPC: { modality: "CREDENCIAMENTO", label: "Chamamento Público/Credenciamento" },
  CHC: { modality: "CREDENCIAMENTO", label: "Chamamento Público/Credenciamento" },
  CNV: { modality: "OTHER", label: "Convite" },
  TMP: { modality: "OTHER", label: "Tomada de Preços" },
  CHP: { modality: "OTHER", label: "Chamamento Público" },
  CPP: { modality: "OTHER", label: "Chamada Pública-PNAE" },
  RDC: { modality: "OTHER", label: "RDC Presencial" },
  RDE: { modality: "OTHER", label: "RDC Eletrônico" },
  EST: { modality: "OTHER", label: "Licitação Lei 13.303/16 Presencial" },
  ESE: { modality: "OTHER", label: "Licitação Lei 13.303/16 Eletrônico" },
  MAI: { modality: "OTHER", label: "Manifestação de Interesse" },
  RIN: { modality: "OTHER", label: "Regras Internacionais" },
};

const PHASE: Record<string, string> = {
  INT: "Fase interna",
  PUB: "Publicação",
  EPU: "Edital publicado",
  HAP: "Habilitação/Propostas",
  ADH: "Adjudicação/Homologação",
};
const RESULT: Record<string, string> = {
  A: "Adjudicado",
  D: "Deserto",
  F: "Fracassado",
  N: "Anulado",
  R: "Revogado",
};

/** "1.234,56", "1234,56" ou "1234.56" → número. */
export function licitaconMoney(v: string | undefined): number | null {
  if (!v) return null;
  const s = v.trim();
  if (!s) return null;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** DD/MM/AAAA (leiaute) ou AAAA-MM-DD → meio-dia de Brasília. */
export function licitaconDate(v: string | undefined): Date | null {
  if (!v) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v.trim());
  const us = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : us ? `${us[1]}-${us[2]}-${us[3]}` : null;
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "00123/2024" e ("123", "2024") viram "123/2024", para comparar com o processo do PNCP. */
export function processKey(text: string | null | undefined, year?: string | null) {
  if (!text) return null;
  const m = /(\d+)\s*(?:\/\s*(\d{4}))?/.exec(text);
  if (!m) return null;
  const y = m[2] ?? year;
  return y ? `${Number(m[1])}/${y}` : null;
}

type Db = Pick<PrismaClient, "procurement" | "procurementItem" | "priceReference">;

export async function projectLicitaconDocument(
  db: Db,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  const { orgao, row, itens } = input.data as LicitaconLicitacao;
  if (!row?.NR_LICITACAO || !row.ANO_LICITACAO) {
    return { outcome: "skipped", issue: `LicitaCon: linha sem número/ano (${input.externalId}).` };
  }
  const estimated = licitaconMoney(row.VL_LICITACAO);
  const awarded = licitaconMoney(row.VL_HOMOLOGADO);
  if ((estimated ?? 0) < 0 || (awarded ?? 0) < 0) {
    return { outcome: "skipped", issue: `Valor negativo em ${input.externalId}.` };
  }
  const mod = LICITACON_MODALITY[row.CD_TIPO_MODALIDADE ?? ""];
  const processNumber = row.NR_PROCESSO
    ? `${row.NR_PROCESSO}${row.ANO_PROCESSO && !row.NR_PROCESSO.includes("/") ? `/${row.ANO_PROCESSO}` : ""}`
    : `${row.NR_LICITACAO}/${row.ANO_LICITACAO}`;

  const existing = await db.procurement.findUnique({
    where: { sourceId_externalId: { sourceId: input.sourceId, externalId: input.externalId } },
    select: { id: true, contentHash: true, version: true },
  });
  // Coletas antigas não traziam itens: o hash só os inclui quando vêm, para não reprocessar tudo à toa.
  const hash = itens ? contentHash({ row, itens }) : contentHash(row);
  if (existing?.contentHash === hash) return { outcome: "unchanged" };
  const year = Number(row.ANO_LICITACAO) || null;

  if (!existing) {
    // Mesma licitação já publicada pelo PNCP (outra fonte, mesmo município)?
    const key = processKey(row.NR_PROCESSO, row.ANO_PROCESSO) ?? processKey(processNumber);
    if (key) {
      const candidates = await db.procurement.findMany({
        where: {
          municipalityId: input.municipalityId,
          sourceId: { not: input.sourceId },
          modality: mod?.modality ?? "OTHER",
          processNumber: { contains: key.split("/")[0]! },
        },
        select: { id: true, processNumber: true },
        take: 20,
      });
      const same = candidates.find((c) => processKey(c.processNumber) === key);
      if (same) {
        // O PNCP não traz os itens com preço homologado: ficam os do LicitaCon na licitação do PNCP.
        if (itens?.length) await syncProcurementItems(db, same.id, year, itens);
        return { outcome: "duplicate" };
      }
    }
  }

  const status = [
    mod?.label ?? row.CD_TIPO_MODALIDADE,
    PHASE[row.CD_TIPO_FASE_ATUAL ?? ""],
    RESULT[row.TP_RESULTADO_GLOBAL ?? ""],
  ]
    .filter(Boolean)
    .join(" · ");
  const fields = {
    processNumber,
    modality: mod?.modality ?? ("OTHER" as const),
    object: row.DS_OBJETO?.trim() || "(objeto não informado na fonte)",
    agency: orgao?.name ?? null,
    estimatedValue: estimated,
    awardedValue: awarded,
    status: status || null,
    // O LicitaCon não traz data de publicação; a abertura fica em openingAt.
    publishedAt: null,
    openingAt: licitaconDate(row.DT_ABERTURA),
    sourceUrl: input.url,
    contentHash: hash,
    editorial: "VALIDATED" as const,
    origin: "AUTOMATED" as const,
    rawData: { orgao, row } as unknown as Prisma.InputJsonValue,
    collectedAt: new Date(),
  };
  if (!existing) {
    const created = await db.procurement.create({
      data: {
        municipalityId: input.municipalityId,
        sourceId: input.sourceId,
        externalId: input.externalId,
        ...fields,
      },
      select: { id: true },
    });
    if (itens) await syncProcurementItems(db, created.id, year, itens);
    return { outcome: "created" };
  }
  await db.procurement.update({
    where: { id: existing.id },
    data: { ...fields, version: existing.version + 1 },
  });
  if (itens) await syncProcurementItems(db, existing.id, year, itens);
  return { outcome: "updated" };
}

/** Colunas DATE: só o dia, em UTC (mesmo padrão do PNCP). */
export function licitaconDay(v: string | undefined): Date | null {
  const d = licitaconDate(v);
  return d ? new Date(`${d.toISOString().slice(0, 10)}T00:00:00Z`) : null;
}

/** Descrição do aditivo pelo que ele muda (os códigos de operação não estão no manual lido). */
export function amendmentKind(a: LicitaconContrato["alteracoes"][number]) {
  const parts: string[] = [];
  if ((licitaconMoney(a.acrescimo) ?? 0) > 0) parts.push("acréscimo de valor");
  if ((licitaconMoney(a.reducao) ?? 0) > 0) parts.push("redução de valor");
  if (Number(a.diasNovoPrazo) > 0) parts.push(`prazo (${Number(a.diasNovoPrazo)} dias)`);
  if (!parts.length && a.outraOperacao.trim()) parts.push(a.outraOperacao.trim().slice(0, 120));
  return parts.join(", ") || "alteração contratual";
}

type ContractDb = Pick<PrismaClient, "procurement" | "contract" | "supplier" | "contractAmendment">;

export async function projectLicitaconContrato(
  db: ContractDb,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  const { orgao, row, contratado, alteracoes } = input.data as LicitaconContrato;
  if (!row?.NR_CONTRATO || !row.ANO_CONTRATO) {
    return {
      outcome: "skipped",
      issue: `LicitaCon: contrato sem número/ano (${input.externalId}).`,
    };
  }
  const value = licitaconMoney(row.VL_CONTRATO);
  if (value === null) {
    return { outcome: "skipped", issue: `Contrato ${input.externalId} sem valor na fonte.` };
  }
  if (value < 0) return { outcome: "skipped", issue: `Valor negativo em ${input.externalId}.` };

  const hash = contentHash({ row, contratado, alteracoes });
  const existing = await db.contract.findUnique({
    where: { sourceId_externalId: { sourceId: input.sourceId, externalId: input.externalId } },
    select: { id: true, contentHash: true },
  });
  if (existing?.contentHash === hash) return { outcome: "unchanged" };

  const name = contratado?.nome?.trim() || null;
  const key = supplierKey(row.NR_DOCUMENTO, name);
  const signedAt = licitaconDay(row.DT_ASSINATURA);

  if (!existing && key && signedAt) {
    // Mesmo contrato já publicado pelo PNCP: mesmo fornecedor, valor e data de assinatura.
    const twin = await db.contract.findFirst({
      where: {
        municipalityId: input.municipalityId,
        sourceId: { not: input.sourceId },
        supplier: { document: key },
        value,
        signedAt,
      },
      select: { id: true },
    });
    if (twin) return { outcome: "duplicate" };
  }

  const supplier = key
    ? await db.supplier.upsert({
        where: { document: key },
        update: name ? { name } : {},
        create: { document: key, name: name ?? key, sourceUrl: input.url },
        select: { id: true },
      })
    : null;
  const procurement = await db.procurement.findUnique({
    where: {
      sourceId_externalId: {
        sourceId: input.sourceId,
        externalId: `licitacon:${row.CD_ORGAO || orgao.code}:${row.ANO_LICITACAO}:${row.CD_TIPO_MODALIDADE}:${row.NR_LICITACAO}`,
      },
    },
    select: { id: true },
  });
  const fields = {
    number: `${row.NR_CONTRATO}/${row.ANO_CONTRATO}`,
    procurementId: procurement?.id ?? null,
    supplierId: supplier?.id ?? null,
    object: row.DS_OBJETO?.trim() || "(objeto não informado na fonte)",
    agency: orgao?.name ?? null,
    value,
    signedAt,
    startsAt: licitaconDay(row.DT_INICIO_VIGENCIA),
    endsAt: licitaconDay(row.DT_FINAL_VIGENCIA),
    sourceUrl: input.url,
    contentHash: hash,
    editorial: "VALIDATED" as const,
    origin: "AUTOMATED" as const,
    rawData: { orgao, row, contratado, alteracoes } as unknown as Prisma.InputJsonValue,
    collectedAt: new Date(),
  };
  const contract = existing
    ? await db.contract.update({ where: { id: existing.id }, data: fields, select: { id: true } })
    : await db.contract.create({
        data: {
          municipalityId: input.municipalityId,
          sourceId: input.sourceId,
          externalId: input.externalId,
          ...fields,
        },
        select: { id: true },
      });
  // Aditivos: espelha a fonte (apaga e recria os deste contrato).
  await db.contractAmendment.deleteMany({ where: { contractId: contract.id } });
  if (alteracoes?.length) {
    await db.contractAmendment.createMany({
      data: alteracoes.map((a, i) => {
        const acr = licitaconMoney(a.acrescimo) ?? 0;
        const red = licitaconMoney(a.reducao) ?? 0;
        return {
          contractId: contract.id,
          number: a.sq || String(i + 1),
          kind: amendmentKind(a),
          valueDelta: acr || red ? acr - red : null,
          sourceUrl: input.url,
        };
      }),
      skipDuplicates: true,
    });
  }
  return { outcome: existing ? "updated" : "created" };
}
