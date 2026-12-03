/**
 * Filtros estruturados de licitações e contratos por órgão (Câmara × Prefeitura) e ano.
 * Usado pelo Gravi quando a pergunta fala de órgão ou ano: a busca por palavras não liga "Câmara" a
 * "CM DE GRAVATAI" (como o TCE-RS escreve), nem entende "em 2022" como filtro.
 * Sem IA: só SQL, com as mesmas regras de visibilidade das páginas.
 */
import type { PrismaClient } from "./generated/prisma/client";

export type AgencyGroup = "camara" | "prefeitura";

/**
 * Órgão da Câmara, como aparece nas fontes: "CM DE GRAVATAI" (LicitaCon), "CAMARA MUNICIPAL DE ..." (PNCP),
 * "PODER LEGISLATIVO ...". O resto do município (PM, secretarias, fundos, autarquias) conta como Prefeitura.
 * Aplicar sobre unaccent(upper(agency)).
 */
export const CAMARA_AGENCY_REGEX = String.raw`\m(CM|CAMARA|LEGISLATIVO|VEREADORES)\M`;

/** Trecho SQL com sinônimos do órgão, para a busca textual achar "Câmara" em "CM DE GRAVATAI". */
export function agencyAliasSql(column: string) {
  return `(CASE WHEN unaccent(upper(coalesce(${column}, ''))) ~ '${CAMARA_AGENCY_REGEX}'
      THEN ' Câmara Municipal Câmara de Vereadores Poder Legislativo'
      WHEN ${column} IS NOT NULL THEN ' Prefeitura Municipal Município Poder Executivo' ELSE '' END)`;
}

const VISIBLE = `('VALIDATED','PUBLISHED','CORRECTED')`;

export interface ProcurementFilter {
  kind: "contract" | "procurement";
  agency?: AgencyGroup | null;
  years?: number[];
  limit?: number;
  hideDemo?: boolean;
}

/** Ids que passam no filtro (mais recentes primeiro) e o total, para o Gravi citar quantos achou. */
export async function filterProcurementIds(
  prisma: PrismaClient,
  municipalityId: string,
  f: ProcurementFilter,
): Promise<{ total: number; ids: string[] }> {
  const limit = Math.min(Math.max(f.limit ?? 20, 1), 50);
  const years = (f.years ?? []).filter((y) => Number.isInteger(y) && y >= 1990 && y <= 2100);
  const where: string[] = [`t."municipalityId" = $1`, `t.editorial IN ${VISIBLE}`];
  if (f.hideDemo) where.push(`t.origin <> 'DEMO'`);
  if (f.agency === "camara")
    where.push(`unaccent(upper(coalesce(t.agency, ''))) ~ '${CAMARA_AGENCY_REGEX}'`);
  if (f.agency === "prefeitura")
    where.push(`unaccent(upper(coalesce(t.agency, ''))) !~ '${CAMARA_AGENCY_REGEX}'`);
  const dateExpr =
    f.kind === "contract"
      ? `coalesce(t."signedAt", t."startsAt")`
      : `coalesce(t."publishedAt", t."openingAt")`;
  // DATE (contrato) já é dia local; timestamptz (licitação) é convertido para o fuso de Brasília.
  const yearExpr =
    f.kind === "contract"
      ? `extract(year from ${dateExpr})::int`
      : `extract(year from ${dateExpr} AT TIME ZONE 'America/Sao_Paulo')::int`;
  where.push(`(cardinality($2::int[]) = 0 OR ${yearExpr} = ANY($2::int[]))`);
  const table = f.kind === "contract" ? "contracts" : "procurements";
  const rows = await prisma.$queryRawUnsafe<{ id: string; total: bigint }[]>(
    `SELECT t.id, count(*) OVER () AS total FROM ${table} t
     WHERE ${where.join(" AND ")}
     ORDER BY ${dateExpr} DESC NULLS LAST, t.id
     LIMIT ${limit}`,
    municipalityId,
    years,
  );
  return { total: Number(rows[0]?.total ?? 0), ids: rows.map((r) => r.id) };
}

/**
 * Nomes de órgão da Câmara como estão gravados (licitações e contratos), para filtros do Prisma,
 * que não aceitam expressão regular. Mesmo critério de CAMARA_AGENCY_REGEX.
 */
export async function camaraAgencyNames(
  prisma: PrismaClient,
  municipalityId: string,
): Promise<string[]> {
  const rows = await prisma.$queryRawUnsafe<{ agency: string }[]>(
    `SELECT DISTINCT t.agency FROM (
       SELECT agency, "municipalityId" FROM contracts
       UNION SELECT agency, "municipalityId" FROM procurements
     ) t
     WHERE t."municipalityId" = $1 AND t.agency IS NOT NULL
       AND unaccent(upper(t.agency)) ~ '${CAMARA_AGENCY_REGEX}'`,
    municipalityId,
  );
  // Ordena aqui: a ordem do banco depende da collation.
  return rows.map((r) => r.agency).sort();
}

/**
 * Condição do Prisma para o grupo de órgão. Como no filtro em SQL, o que não é da Câmara
 * (inclusive registro sem órgão informado) conta como Prefeitura.
 */
export function agencyGroupWhere(group: AgencyGroup, camaraNames: string[]) {
  return group === "camara"
    ? { agency: { in: camaraNames } }
    : { OR: [{ agency: null }, { agency: { notIn: camaraNames } }] };
}
