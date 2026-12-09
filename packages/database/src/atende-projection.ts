/**
 * Projeção das despesas por credor (coletor atende.despesas) na tabela expenses.
 *
 * - Cada linha do documento (órgão, unidade, fonte de recurso) vira três registros: empenhado líquido
 *   (empenhado − anulado), liquidado e pago, acumulados no exercício até a data consultada.
 * - Credor com CNPJ é ligado ao fornecedor (suppliers, chave = CNPJ só com dígitos, a mesma do PNCP e do
 *   LicitaCon). O grupo das pessoas físicas fica sem fornecedor e sem nenhum dado pessoal.
 * - Linhas que sumiram da fonte numa nova leitura do mesmo credor e exercício são apagadas.
 */
import type { AtendeCreditorDocument } from "@g360/collectors";
import { contentHash } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";
import type { ProjectionInput, ProjectionResult } from "./pncp-projection";

type Db = Pick<PrismaClient, "expense" | "supplier">;

const STAGES = ["COMMITTED", "LIQUIDATED", "PAID"] as const;

function isDoc(d: unknown): d is AtendeCreditorDocument {
  const x = d as Partial<AtendeCreditorDocument> | null;
  return Boolean(
    x &&
      Number.isInteger(x.ano) &&
      typeof x.nome === "string" &&
      (x.cnpj === null || (typeof x.cnpj === "string" && /^\d{14}$/.test(x.cnpj))) &&
      Array.isArray(x.linhas) &&
      x.linhas.every(
        (l) =>
          typeof l.orgaoCodigo === "string" &&
          typeof l.unidadeCodigo === "string" &&
          [l.empenhado, l.anulado, l.liquidado, l.pago].every((v) => Number.isFinite(v)),
      ),
  );
}

/** Mês da data final consultada (DD/MM/AAAA): os valores são acumulados até ele. */
function monthOf(ate: string) {
  const m = /^\d{2}\/(\d{2})\/\d{4}$/.exec(ate);
  return m ? Number(m[1]) : null;
}

export async function projectAtendeExpenses(
  db: Db,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  if (!isDoc(input.data)) {
    return {
      outcome: "skipped",
      issue: `Despesa do Atende.Net em formato inesperado: ${input.externalId}`,
    };
  }
  const d = input.data;
  const supplier = d.cnpj
    ? await db.supplier.upsert({
        where: { document: d.cnpj },
        update: {},
        create: { document: d.cnpj, name: d.nome.trim() || d.cnpj, sourceUrl: input.url },
        select: { id: true },
      })
    : null;
  const prefix = `${input.externalId}:`;
  const keep: string[] = [];
  let created = 0;
  let updated = 0;
  for (const l of d.linhas) {
    const externalId = `${prefix}${l.orgaoCodigo}.${l.unidadeCodigo}:${l.fonteRecurso || "-"}`;
    keep.push(externalId);
    const amounts: Record<(typeof STAGES)[number], number> = {
      COMMITTED: Math.round((l.empenhado - l.anulado) * 100) / 100,
      LIQUIDATED: l.liquidado,
      PAID: l.pago,
    };
    for (const stage of STAGES) {
      const fields = {
        municipalityId: input.municipalityId,
        fiscalYear: d.ano,
        month: monthOf(d.ate),
        agency: l.orgao || null,
        fundingSource: l.fonteRecursoDescricao || l.fonteRecurso || null,
        supplierId: supplier?.id ?? null,
        description:
          d.cnpj === null
            ? `${l.unidade} · pessoas físicas (${d.credoresPessoaFisica ?? 0} credores no ano)`
            : l.unidade || null,
        amount: amounts[stage].toFixed(2),
        sourceUrl: input.url,
        rawData: { ...l, ate: d.ate },
      };
      const hash = contentHash(fields);
      const where = {
        sourceId_externalId_stage: { sourceId: input.sourceId, externalId, stage },
      };
      const current = await db.expense.findUnique({ where, select: { contentHash: true } });
      if (!current) {
        await db.expense.create({
          data: { ...fields, sourceId: input.sourceId, externalId, stage, contentHash: hash },
        });
        created++;
      } else if (current.contentHash !== hash) {
        await db.expense.update({
          where,
          data: { ...fields, contentHash: hash, collectedAt: new Date() },
        });
        updated++;
      }
    }
  }
  const removed = await db.expense.deleteMany({
    where: {
      sourceId: input.sourceId,
      externalId: { startsWith: prefix, notIn: keep },
    },
  });
  if (created > 0) return { outcome: "created" };
  return { outcome: updated > 0 || removed.count > 0 ? "updated" : "unchanged" };
}
