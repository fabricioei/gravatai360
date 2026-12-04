/**
 * Busca por significado (embeddings em pgvector, ADR-0005).
 *
 * - Só dados oficiais públicos são indexados (projetos de lei, leis, licitações, contratos e documentos).
 *   Ideias, perguntas e problemas enviados por cidadãos nunca vão para o serviço de embeddings.
 * - Este módulo não chama nenhuma API: recebe uma função `embed` (a do pacote @g360/ai, ou uma falsa nos
 *   testes). Sem ela, o site continua só com a busca textual.
 * - A visibilidade é conferida de novo na consulta (mesmos blocos da busca textual), então um registro
 *   despublicado não aparece mesmo que o índice ainda o tenha.
 */
import type { PrismaClient } from "./generated/prisma/client";
import { agencyAliasSql } from "./procurement-filter";
import { SEARCH_KINDS, unionBlocks, type SearchHit, type SearchKind } from "./search";

export const EMBEDDING_DIMENSIONS = 1024;

/** Tipos que entram no índice semântico. */
export const SEMANTIC_KINDS = ["bill", "law", "procurement", "contract", "document"] as const;
export type SemanticKind = (typeof SEMANTIC_KINDS)[number];

export type EmbedFn = (texts: string[]) => Promise<{ vectors: number[][]; tokens: number }>;

const VISIBLE = `('VALIDATED','PUBLISHED','CORRECTED')`;

/** Texto indexado de cada tipo (o mesmo conteúdo que a busca textual lê, sem dados de cidadãos). */
function sourceBlocks(hideDemo: boolean): Record<SemanticKind, string> {
  const demo = hideDemo ? `AND t.origin <> 'DEMO'` : "";
  return {
    bill: `SELECT 'bill'::text AS kind, t.id, t."municipalityId",
        t.kind || ' ' || t.number || '/' || t.year || '. ' || t.summary
          || coalesce('. Temas: ' || nullif(array_to_string(t.topics, ', '), ''), '') AS text
      FROM legislative_projects t WHERE t.status = 'PUBLISHED' ${demo}`,
    law: `SELECT 'law'::text, t.id, t."municipalityId",
        t.kind || ' ' || t.number || '/' || t.year || '. ' || t.summary
      FROM laws t WHERE t.status = 'PUBLISHED' ${demo}`,
    procurement: `SELECT 'procurement'::text, t.id, t."municipalityId",
        'Licitação ' || coalesce(t."processNumber", '') || '. ' || t.object
          || coalesce('. Órgão: ' || t.agency || '.' || ${agencyAliasSql("t.agency")}, '')
      FROM procurements t WHERE t.editorial IN ${VISIBLE} AND t."duplicateOfId" IS NULL ${demo}`,
    contract: `SELECT 'contract'::text, t.id, t."municipalityId",
        'Contrato ' || t.number || '. ' || t.object
          || coalesce('. Órgão: ' || t.agency || '.' || ${agencyAliasSql("t.agency")}, '')
          || coalesce('. Fornecedor: ' || s.name, '')
      FROM contracts t LEFT JOIN suppliers s ON s.id = t."supplierId"
      WHERE t.editorial IN ${VISIBLE} ${demo}`,
    document: `SELECT 'document'::text, c.id, d."municipalityId", d.title || '. ' || c.text
      FROM document_chunks c JOIN source_documents d ON d.id = c."documentId"
      WHERE d.status IN ${VISIBLE} AND c.version = d."currentVersion"
        ${hideDemo ? `AND d.origin <> 'DEMO'` : ""}`,
  };
}

/** Textos longos são cortados (o modelo tem limite de entrada e o começo concentra o assunto). */
export const MAX_EMBED_CHARS = 6000;

export interface PendingEmbedding {
  kind: SemanticKind;
  id: string;
  municipalityId: string | null;
  text: string;
  hash: string;
}

/** Registros visíveis sem embedding para `model`, ou cujo texto mudou desde a última indexação. */
export async function pendingEmbeddings(
  prisma: PrismaClient,
  opts: { model: string; limit?: number; hideDemo?: boolean; kinds?: SemanticKind[] },
): Promise<PendingEmbedding[]> {
  const blocks = sourceBlocks(opts.hideDemo ?? false);
  const kinds = opts.kinds?.length ? opts.kinds : [...SEMANTIC_KINDS];
  const union = kinds
    .map((k) => `SELECT * FROM (${blocks[k]}) AS s_${k}(kind, id, "municipalityId", text)`)
    .join("\nUNION ALL\n");
  const limit = Math.min(Math.max(opts.limit ?? 500, 1), 5000);
  return prisma.$queryRawUnsafe<PendingEmbedding[]>(
    `WITH src AS (
       SELECT kind, id, "municipalityId", left(text, ${MAX_EMBED_CHARS}) AS text FROM (${union}) u
     )
     SELECT src.kind, src.id, src."municipalityId", src.text, md5(src.text) AS hash
     FROM src LEFT JOIN search_embeddings e
       ON e.kind = src.kind AND e."entityId" = src.id AND e.model = $1
     WHERE e.id IS NULL OR e."contentHash" <> md5(src.text)
     ORDER BY src.kind, src.id
     LIMIT ${limit}`,
    opts.model,
  );
}

export function toVectorLiteral(v: number[]) {
  if (v.length !== EMBEDDING_DIMENSIONS)
    throw new Error(`Embedding com ${v.length} dimensões; esperado ${EMBEDDING_DIMENSIONS}.`);
  if (!v.every((x) => Number.isFinite(x))) throw new Error("Embedding com valor inválido.");
  return `[${v.join(",")}]`;
}

async function saveEmbedding(
  prisma: PrismaClient,
  model: string,
  p: PendingEmbedding,
  v: number[],
) {
  await prisma.$executeRawUnsafe(
    `INSERT INTO search_embeddings (id, "municipalityId", kind, "entityId", model, "contentHash", embedding, "updatedAt")
     VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6::vector, now())
     ON CONFLICT (kind, "entityId", model) DO UPDATE
       SET "contentHash" = EXCLUDED."contentHash", embedding = EXCLUDED.embedding,
           "municipalityId" = EXCLUDED."municipalityId", "updatedAt" = now()`,
    p.municipalityId,
    p.kind,
    p.id,
    model,
    p.hash,
    toVectorLiteral(v),
  );
}

export interface IndexResult {
  pending: number;
  indexed: number;
  tokens: number;
  removed: number;
}

/**
 * Indexa o que falta, em lotes. `limit` protege o custo de cada execução; o resto fica para a próxima.
 * Também apaga do índice registros que deixaram de existir.
 */
export async function indexEmbeddings(
  prisma: PrismaClient,
  embed: EmbedFn,
  opts: { model: string; limit?: number; batchSize?: number; hideDemo?: boolean },
): Promise<IndexResult> {
  const removed = await removeOrphanEmbeddings(prisma);
  const pending = await pendingEmbeddings(prisma, opts);
  const size = Math.min(Math.max(opts.batchSize ?? 64, 1), 256);
  let indexed = 0;
  let tokens = 0;
  for (let i = 0; i < pending.length; i += size) {
    const batch = pending.slice(i, i + size);
    const out = await embed(batch.map((p) => p.text));
    if (out.vectors.length !== batch.length)
      throw new Error(
        `O serviço devolveu ${out.vectors.length} embeddings para ${batch.length} textos.`,
      );
    tokens += out.tokens;
    for (let j = 0; j < batch.length; j++) {
      await saveEmbedding(prisma, opts.model, batch[j]!, out.vectors[j]!);
      indexed++;
    }
  }
  return { pending: pending.length, indexed, tokens, removed };
}

/** Remove do índice o que foi apagado na origem (a visibilidade já é filtrada na consulta). */
export async function removeOrphanEmbeddings(prisma: PrismaClient) {
  return prisma.$executeRawUnsafe(`
    DELETE FROM search_embeddings e WHERE
      (e.kind = 'bill' AND NOT EXISTS (SELECT 1 FROM legislative_projects t WHERE t.id = e."entityId"))
      OR (e.kind = 'law' AND NOT EXISTS (SELECT 1 FROM laws t WHERE t.id = e."entityId"))
      OR (e.kind = 'procurement' AND NOT EXISTS (SELECT 1 FROM procurements t WHERE t.id = e."entityId"))
      OR (e.kind = 'contract' AND NOT EXISTS (SELECT 1 FROM contracts t WHERE t.id = e."entityId"))
      OR (e.kind = 'document' AND NOT EXISTS (SELECT 1 FROM document_chunks t WHERE t.id = e."entityId"))`);
}

/** Quantos registros visíveis existem e quantos já estão no índice, por tipo (para o painel). */
export async function embeddingCoverage(
  prisma: PrismaClient,
  opts: { model: string; hideDemo?: boolean },
): Promise<{ kind: SemanticKind; total: number; indexed: number }[]> {
  const blocks = sourceBlocks(opts.hideDemo ?? false);
  const union = SEMANTIC_KINDS.map(
    (k) => `SELECT * FROM (${blocks[k]}) AS s_${k}(kind, id, "municipalityId", text)`,
  ).join("\nUNION ALL\n");
  const rows = await prisma.$queryRawUnsafe<
    { kind: SemanticKind; total: bigint; indexed: bigint }[]
  >(
    `SELECT src.kind, count(*) AS total,
       count(e.id) FILTER (WHERE e."contentHash" = md5(left(src.text, ${MAX_EMBED_CHARS}))) AS indexed
     FROM (${union}) src
     LEFT JOIN search_embeddings e ON e.kind = src.kind AND e."entityId" = src.id AND e.model = $1
     GROUP BY src.kind`,
    opts.model,
  );
  const byKind = new Map(rows.map((r) => [r.kind, r]));
  return SEMANTIC_KINDS.map((kind) => ({
    kind,
    total: Number(byKind.get(kind)?.total ?? 0),
    indexed: Number(byKind.get(kind)?.indexed ?? 0),
  }));
}

/**
 * Resultados mais próximos da pergunta, só entre os visíveis do município.
 * `maxDistance` (distância de cosseno, 0 a 2) corta o que é parecido demais de longe: sem isso,
 * qualquer pergunta sempre "acharia" alguma coisa.
 */
export async function semanticSearch(
  prisma: PrismaClient,
  municipalityId: string,
  queryVector: number[],
  opts: {
    model: string;
    kinds?: SearchKind[];
    limit?: number;
    maxDistance?: number;
    hideDemo?: boolean;
  },
): Promise<SearchHit[]> {
  const wanted = (
    opts.kinds?.length ? opts.kinds : (Object.keys(SEARCH_KINDS) as SearchKind[])
  ).filter((k): k is SemanticKind => (SEMANTIC_KINDS as readonly string[]).includes(k));
  if (wanted.length === 0) return [];
  const union = unionBlocks(wanted, opts.hideDemo);
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
  const maxDistance = opts.maxDistance ?? 0.6;
  const rows = await prisma.$queryRawUnsafe<(SearchHit & { distance: number })[]>(
    `WITH near AS (
       SELECT kind, "entityId", embedding <=> $1::vector AS distance
       FROM search_embeddings
       WHERE model = $3 AND kind = ANY($4::text[])
         AND ("municipalityId" = $2 OR "municipalityId" IS NULL)
       ORDER BY embedding <=> $1::vector
       LIMIT ${limit * 4}
     ), docs AS (${union})
     SELECT docs.kind, docs.id, docs.title, left(docs.snippet, 280) AS snippet, docs.url, docs.date,
       (1 - near.distance)::float8 AS rank, near.distance::float8 AS distance
     FROM near JOIN docs ON docs.kind = near.kind AND docs.id = near."entityId"
     WHERE near.distance <= $5
     ORDER BY near.distance
     LIMIT ${limit}`,
    toVectorLiteral(queryVector),
    municipalityId,
    opts.model,
    wanted,
    maxDistance,
  );
  return rows.map(({ distance: _d, ...r }) => ({ ...r, rank: Number(r.rank) }));
}

/**
 * Junta listas de resultados (busca textual + por significado) por Reciprocal Rank Fusion.
 * Empate: vale a ordem das listas (a textual vem primeiro, porque acerta nomes e números exatos).
 */
export function fuseHits(lists: SearchHit[][], limit = 30, k = 60): SearchHit[] {
  const score = new Map<string, { hit: SearchHit; score: number; first: number }>();
  lists.forEach((list, li) => {
    list.forEach((hit, pos) => {
      const key = `${hit.kind}:${hit.id}`;
      const add = 1 / (k + pos + 1);
      const cur = score.get(key);
      if (cur) cur.score += add;
      else score.set(key, { hit, score: add, first: li * 1000 + pos });
    });
  });
  return [...score.values()]
    .sort((a, b) => b.score - a.score || a.first - b.first)
    .slice(0, limit)
    .map((s) => ({ ...s.hit, rank: s.score }));
}
