import { NextResponse, type NextRequest } from "next/server";
import { OPENBOT_SUMMARY_FORMAT, OPENBOT_SUMMARY_MAX_ITEMS } from "@g360/ai";
import { prisma } from "@g360/database";
import {
  SUMMARY_KINDS,
  isSummaryKind,
  summaryCandidates,
  summarySource,
  type SummaryKind,
  type SummarySource,
} from "@g360/database/plain-summary";
import { recordAudit } from "@/lib/audit";
import { getMunicipality } from "@/lib/data";
import { ipOf, openbotGuard } from "@/lib/openbot-guard";
import {
  SUMMARY_INSTRUCTIONS,
  SUMMARY_QUEUE_MAX,
  processSummaryBatch,
  queueItem,
} from "@/lib/openbot-summaries";
import { SUMMARY_DAILY_LIMIT } from "@/lib/summaries";

export const dynamic = "force-dynamic";

/**
 * Resumos escritos pelo OpenBot (contrato `g360.resumos/v1`, docs/OPENBOT-ATUALIZACOES.md).
 * GET: fila de registros públicos sem resumo, com o texto oficial e as instruções.
 * POST: o agente devolve os rascunhos; os que passam no verificador caem em /admin/resumos e só vão ao
 * site depois que uma pessoa revisa e publica. Mesmo token da entrada do OpenBot (OPENBOT_INBOX_TOKEN).
 */
const MAX_BYTES = 128 * 1024;
const HIDE_DEMO = process.env.NODE_ENV === "production";
const PATH = "/api/openbot/resumos";

const fail = (status: number, erro: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ formato: OPENBOT_SUMMARY_FORMAT, erro, ...extra }, { status });

const guard = (req: NextRequest) =>
  openbotGuard(req, { format: OPENBOT_SUMMARY_FORMAT, path: PATH, bucket: "openbot-resumos" });

/** Rascunhos que ainda cabem hoje: o teto é o mesmo dos rascunhos pedidos à OpenAI pelo painel. */
async function room() {
  const used = await prisma.aiQuery.count({
    where: {
      status: { startsWith: "summary" },
      createdAt: { gte: new Date(Date.now() - 86_400_000) },
    },
  });
  return Math.max(SUMMARY_DAILY_LIMIT - used, 0);
}

const load = (kind: SummaryKind, id: string) =>
  summarySource(prisma, kind, id, { hideDemo: HIDE_DEMO });

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const m = await getMunicipality();
  if (!m) return fail(503, "Município não cadastrado.");
  const sp = req.nextUrl.searchParams;
  const tipo = sp.get("tipo");
  if (tipo && !isSummaryKind(tipo))
    return fail(400, `tipo desconhecido (use ${Object.keys(SUMMARY_KINDS).join(", ")}).`);
  const limit = Math.min(Math.max(Number(sp.get("limite")) || 10, 1), SUMMARY_QUEUE_MAX);
  const free = await room();
  const want = Math.min(limit, free);
  const kinds = tipo ? [tipo as SummaryKind] : (Object.keys(SUMMARY_KINDS) as SummaryKind[]);

  const items: ReturnType<typeof queueItem>[] = [];
  if (want > 0) {
    // Primeiro, rascunhos em revisão cujo texto oficial mudou (precisam ser refeitos).
    const drafts = await prisma.plainSummary.findMany({
      where: { municipalityId: m.id, status: "AWAITING_REVIEW", kind: { in: kinds } },
      orderBy: { generatedAt: "asc" },
      take: 50,
      select: { kind: true, entityId: true, sourceHash: true },
    });
    for (const d of drafts) {
      if (items.length >= want || !isSummaryKind(d.kind)) continue;
      const src = await load(d.kind, d.entityId);
      if (src && src.municipalityId === m.id && src.hash !== d.sourceHash)
        items.push(queueItem(src, true));
    }
    for (const k of kinds) {
      if (items.length >= want) break;
      const ids = await summaryCandidates(prisma, m.id, k, {
        limit: want - items.length,
        hideDemo: HIDE_DEMO,
      });
      for (const id of ids) {
        const src: SummarySource | null = await load(k, id);
        if (src && src.municipalityId === m.id) items.push(queueItem(src));
      }
    }
  }

  return NextResponse.json({
    formato: OPENBOT_SUMMARY_FORMAT,
    ok: true,
    limite_diario: SUMMARY_DAILY_LIMIT,
    cabem_hoje: free,
    resumos_por_lote: OPENBOT_SUMMARY_MAX_ITEMS,
    instrucoes: SUMMARY_INSTRUCTIONS,
    formato_resposta: {
      resumo: { tipo: "…", id: "…", hash: "…", resumo: "texto" },
      impacto: { tipo: "billImpact", id: "…", hash: "…", pontos: ["texto"], sem_base: false },
    },
    itens: items,
  });
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  if (!(req.headers.get("content-type") ?? "").includes("application/json"))
    return fail(415, "Envie Content-Type: application/json.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES)
    return fail(413, "Lote grande demais (máximo 128 KB).");
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BYTES) return fail(413, "Lote grande demais (máximo 128 KB).");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "JSON inválido.");
  }
  const m = await getMunicipality();
  if (!m) return fail(503, "Município não cadastrado.");

  const result = await processSummaryBatch(body, {
    room: await room(),
    loadSource: async (kind, id) => {
      const src = await load(kind, id);
      return src && src.municipalityId === m.id ? src : null;
    },
    existing: (kind, id) =>
      prisma.plainSummary.findUnique({
        where: { kind_entityId: { kind, entityId: id } },
        select: { status: true, sourceHash: true },
      }),
    save: async ({ kind, src, text, agent }) => {
      const model = `openbot:${agent}`;
      const data = {
        municipalityId: m.id,
        text,
        sourceText: src.text,
        sourceHash: src.hash,
        model,
        problems: [],
        status: "AWAITING_REVIEW" as const,
        generatedAt: new Date(),
        reviewedById: null,
        reviewedAt: null,
        publishedAt: null,
      };
      await prisma.plainSummary.upsert({
        where: { kind_entityId: { kind, entityId: src.id } },
        update: data,
        create: { kind, entityId: src.id, ...data },
      });
      // Conta no teto diário e aparece no painel de uso da IA.
      await prisma.aiQuery.create({
        data: { question: `Resumo: ${src.title}`, status: "summary_draft", problems: [], model },
      });
    },
  });
  if (!result.ok) return fail(422, "Lote fora do formato.", { problemas: result.problems });

  const count = (s: string) => result.response.resultados.filter((x) => x.situacao === s).length;
  await recordAudit({
    actorId: null,
    action: "openbot.summaries",
    entityType: "plain_summary",
    after: {
      agente: result.response.agente,
      recebidos: count("recebido"),
      recusados: count("recusado"),
      desatualizados: count("desatualizado"),
      ja_tinham: count("ja_tem_resumo"),
    },
    ip: ipOf(req),
  });
  return NextResponse.json(result.response);
}
