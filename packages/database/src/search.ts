/**
 * Busca textual nos dados publicados do site (português, sem acento, com radicais).
 * Não usa IA nem serviço externo: só PostgreSQL (unaccent + full text search 'portuguese').
 * Só entra o que já aparece em público: mesmas regras de visibilidade das páginas.
 */
import type { PrismaClient } from "./generated/prisma/client";
import { agencyAliasSql } from "./procurement-filter";

export const SEARCH_KINDS = {
  representative: "Representante",
  bill: "Projeto de lei",
  law: "Lei",
  decree: "Decreto",
  procurement: "Licitação",
  contract: "Contrato",
  supplier: "Fornecedor",
  idea: "Ideia",
  question: "Pergunta",
  report: "Problema no bairro",
  document: "Documento oficial",
} as const;
export type SearchKind = keyof typeof SEARCH_KINDS;

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  snippet: string;
  url: string;
  date: Date | null;
  rank: number;
}

const VISIBLE = `('VALIDATED','PUBLISHED','CORRECTED')`;

/** Coluna DATE como meio-dia de Brasília: evita que o dia apareça um antes ao formatar no fuso local. */
const dayAtNoon = (col: string) =>
  `((${col})::timestamp AT TIME ZONE 'America/Sao_Paulo' + interval '12 hours')`;

export function normalizeQuery(q: string) {
  return q.replace(/\s+/g, " ").trim().slice(0, 200);
}

/**
 * Consultas por tipo, já com as regras de visibilidade. $2 = município.
 * Cada bloco devolve (kind, id, title, snippet, url, date, doc). Usadas também pela busca por significado.
 */
export function searchBlocks(hideDemo = false): Record<SearchKind, string> {
  const demo = hideDemo ? `AND t.origin <> 'DEMO'` : "";
  return {
    representative: `SELECT 'representative' AS kind, t.id, t."ballotName" AS title, t."fullName" AS snippet,
        '/representantes/' || t.slug AS url, NULL::timestamptz AS date,
        t."ballotName" || ' ' || t."fullName" AS doc
      FROM representatives t WHERE t."municipalityId" = $2 AND t.status = 'PUBLISHED' ${demo}`,
    bill: `SELECT 'bill', t.id, t.kind || ' ' || t.number || '/' || t.year, t.summary,
        '/projetos-de-lei/' || t.id, t."filedAt"::timestamptz,
        t.kind || ' ' || t.number || '/' || t.year || ' ' || t.summary || ' ' || array_to_string(t.topics, ' ')
      FROM legislative_projects t WHERE t."municipalityId" = $2 AND t.status = 'PUBLISHED' ${demo}`,
    law: `SELECT 'law', t.id, t.kind || ' ' || t.number || '/' || t.year, t.summary,
        t."officialUrl", ${dayAtNoon(`coalesce(t."publishedAt", t."sanctionedAt")`)},
        t.kind || ' ' || t.number || '/' || t.year || ' ' || t.summary
      FROM laws t WHERE t."municipalityId" = $2 AND t.status = 'PUBLISHED' ${demo}`,
    decree: `SELECT 'decree', t.id, 'Decreto ' || t.number || '/' || t.year, t.summary,
        t."officialUrl", ${dayAtNoon(`coalesce(t."publishedAt", t."signedAt")`)},
        'Decreto ' || t.number || ' ' || replace(t.number, '.', '') || '/' || t.year || ' ' || t.summary
      FROM decrees t WHERE t."municipalityId" = $2 AND t.status = 'PUBLISHED' ${demo}`,
    procurement: `SELECT 'procurement', t.id, coalesce(t."processNumber", 'Licitação'), t.object,
        '/licitacoes/' || t.id, t."publishedAt",
        'Licitação ' || coalesce(t."processNumber", '') || ' ' || t.object || ' ' || coalesce(t.agency, '')
          || ${agencyAliasSql("t.agency")}
          || coalesce(' ' || extract(year from coalesce(t."publishedAt", t."openingAt") AT TIME ZONE 'America/Sao_Paulo')::int, '')
      FROM procurements t WHERE t."municipalityId" = $2 AND t.editorial IN ${VISIBLE} AND t."duplicateOfId" IS NULL ${demo}`,
    contract: `SELECT 'contract', t.id, 'Contrato ' || t.number, t.object,
        '/contratos/' || t.id, t."signedAt"::timestamptz,
        'Contrato ' || t.number || ' ' || t.object || ' ' || coalesce(t.agency, '') || ' ' || coalesce(s.name, '')
          || ${agencyAliasSql("t.agency")}
          || coalesce(' ' || extract(year from coalesce(t."signedAt", t."startsAt"))::int, '')
      FROM contracts t LEFT JOIN suppliers s ON s.id = t."supplierId"
      WHERE t."municipalityId" = $2 AND t.editorial IN ${VISIBLE} ${demo}`,
    supplier: `SELECT DISTINCT ON (s.id) 'supplier', s.id, s.name, s.document,
        '/fornecedores/' || s.id, NULL::timestamptz, s.name || ' ' || s.document
      FROM suppliers s JOIN contracts t ON t."supplierId" = s.id
      WHERE t."municipalityId" = $2 AND t.editorial IN ${VISIBLE} ${demo}`,
    idea: `SELECT 'idea', t.id, t.title, t.proposal, '/ideias/' || t.id, t."createdAt",
        t.title || ' ' || t.problem || ' ' || t.proposal || ' ' || t.category
      FROM citizen_ideas t WHERE t."municipalityId" = $2 AND t.moderation = 'APPROVED'`,
    question: `SELECT 'question', t.id, t.subject, t.body, '/minha-voz/' || t.protocol, t."createdAt",
        t.subject || ' ' || t.body
      FROM citizen_questions t WHERE t."municipalityId" = $2 AND t.visibility = 'PUBLIC'
        AND t.status IN ('FORWARDING_AUTHORIZED','DELIVERED','AWAITING_RESPONSE','ANSWERED','PUBLISHED','FOLLOW_UP')`,
    report: `SELECT 'report', t.id, coalesce(t."locationHint", 'Problema registrado'), t.description,
        '/meu-bairro/problemas/' || t.id, t."createdAt",
        t.description || ' ' || coalesce(t."locationHint", '')
      FROM citizen_reports t WHERE t."municipalityId" = $2
        AND t.status IN ('REGISTERED','FORWARDED','ACKNOWLEDGED','RESOLVED')`,
    document: `SELECT 'document', c.id, d.title, c.text, d.url, d."publishedAt", d.title || ' ' || c.text
      FROM document_chunks c JOIN source_documents d ON d.id = c."documentId"
      WHERE (d."municipalityId" = $2 OR d."municipalityId" IS NULL) AND d.status IN ${VISIBLE}
        AND c.version = d."currentVersion" ${hideDemo ? `AND d.origin <> 'DEMO'` : ""}`,
  };
}

/** União dos blocos com nomes de coluna fixos (o primeiro bloco nem sempre nomeia as colunas). */
export function unionBlocks(kinds: SearchKind[], hideDemo = false) {
  const blocks = searchBlocks(hideDemo);
  return kinds
    .filter((k) => k in blocks)
    .map((k) => `SELECT * FROM (${blocks[k]}) AS b_${k}(kind, id, title, snippet, url, date, doc)`)
    .join("\nUNION ALL\n");
}

/**
 * @param hideDemo em produção, dados DEMO nunca aparecem.
 */
export async function siteSearch(
  prisma: PrismaClient,
  municipalityId: string,
  rawQuery: string,
  opts: { limit?: number; kinds?: SearchKind[]; hideDemo?: boolean } = {},
): Promise<SearchHit[]> {
  const q = normalizeQuery(rawQuery);
  if (q.length < 2) return [];
  const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
  const kinds = opts.kinds?.length ? opts.kinds : (Object.keys(SEARCH_KINDS) as SearchKind[]);
  const union = unionBlocks(kinds, opts.hideDemo);
  if (!union) return [];
  const sql = `
    WITH q AS (
      SELECT websearch_to_tsquery('portuguese', unaccent($1::text)) AS tsq,
             '%' || replace(replace(unaccent($1::text), '%', ''), '_', '') || '%' AS pat
    ), docs AS (${union})
    SELECT kind, id, title, left(snippet, 280) AS snippet, url, date,
      (ts_rank(to_tsvector('portuguese', unaccent(doc)), q.tsq)
        + CASE WHEN unaccent(doc) ILIKE q.pat THEN 0.5 ELSE 0 END)::float8 AS rank
    FROM docs, q
    WHERE to_tsvector('portuguese', unaccent(doc)) @@ q.tsq OR unaccent(doc) ILIKE q.pat
    ORDER BY rank DESC, date DESC NULLS LAST
    LIMIT ${limit}`;
  const rows = await prisma.$queryRawUnsafe<SearchHit[]>(sql, q, municipalityId);
  return rows.map((r) => ({ ...r, rank: Number(r.rank) }));
}
