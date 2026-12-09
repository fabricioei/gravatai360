/**
 * Projeção das séries do IBGE (coletor ibge.agregados) na tabela indicators.
 *
 * - Cada ano publicado vira um indicador (município, chave, ano) com origem AUTOMATED e status PUBLISHED:
 *   é o número oficial do IBGE, com o link da consulta à API.
 * - O IBGE revisa séries (ex.: estimativas recalculadas depois do Censo): o valor é atualizado quando muda.
 * - Um indicador arquivado no painel (status ARCHIVED) não volta a ser publicado pela coleta.
 */
import type { IbgeSeriesDocument } from "@g360/collectors";
import type { PrismaClient } from "./generated/prisma/client";
import type { ProjectionInput, ProjectionResult } from "./pncp-projection";

type Db = Pick<PrismaClient, "indicator">;

function isSeries(d: unknown): d is IbgeSeriesDocument {
  const s = d as Partial<IbgeSeriesDocument> | null;
  return Boolean(
    s &&
      typeof s.key === "string" &&
      s.key.startsWith("ibge.") &&
      typeof s.label === "string" &&
      typeof s.unit === "string" &&
      Number.isInteger(s.tabela) &&
      Number.isInteger(s.variavel) &&
      s.valores &&
      typeof s.valores === "object" &&
      Object.entries(s.valores).every(([k, v]) => /^\d{4}$/.test(k) && Number.isFinite(v)),
  );
}

export async function projectIbgeSeries(db: Db, input: ProjectionInput): Promise<ProjectionResult> {
  if (!isSeries(input.data)) {
    return {
      outcome: "skipped",
      issue: `Série do IBGE em formato inesperado: ${input.externalId}`,
    };
  }
  const s = input.data;
  const methodology =
    `IBGE, tabela ${s.tabela}, variável ${s.variavel} (${s.variavelNome || s.label}; ` +
    `unidade na fonte: ${s.unidadeFonte || s.unit}).`;
  let created = 0;
  let updated = 0;
  for (const [ano, value] of Object.entries(s.valores)) {
    const periodStart = new Date(`${ano}-01-01T00:00:00Z`);
    const periodEnd = new Date(`${ano}-12-31T00:00:00Z`);
    const where = {
      municipalityId_key_periodStart_periodEnd: {
        municipalityId: input.municipalityId,
        key: s.key,
        periodStart,
        periodEnd,
      },
    };
    const current = await db.indicator.findUnique({ where, select: { value: true } });
    if (!current) {
      await db.indicator.create({
        data: {
          municipalityId: input.municipalityId,
          key: s.key,
          label: s.label,
          value: value.toFixed(2),
          unit: s.unit,
          periodStart,
          periodEnd,
          sourceId: input.sourceId,
          sourceUrl: input.url,
          methodology,
          collectedAt: new Date(),
          status: "PUBLISHED",
          origin: "AUTOMATED",
        },
      });
      created++;
    } else if (Number(current.value).toFixed(2) !== value.toFixed(2)) {
      await db.indicator.update({
        where,
        data: {
          value: value.toFixed(2),
          label: s.label,
          sourceUrl: input.url,
          methodology,
          collectedAt: new Date(),
        },
      });
      updated++;
    }
  }
  return { outcome: created > 0 ? "created" : updated > 0 ? "updated" : "unchanged" };
}
