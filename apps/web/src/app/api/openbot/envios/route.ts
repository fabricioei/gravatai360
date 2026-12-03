import { NextResponse, type NextRequest } from "next/server";
import { OPENBOT_FORMAT, OPENBOT_MAX_ITEMS, blockedHostsFromEnv } from "@g360/ai";
import { prisma } from "@g360/database";
import { INBOX_PENDING_LIMIT, receiveSubmission } from "@g360/database/agent-inbox";
import { recordAudit, recordSecurityEvent } from "@/lib/audit";
import { getMunicipality } from "@/lib/data";
import { bearerMatches, processBatch } from "@/lib/openbot-inbox";
import { authRateLimitStore } from "@/lib/rate-limit-store";

export const dynamic = "force-dynamic";

/**
 * Entrada do OpenBot (contrato `g360.openbot/v1`, docs/OPENBOT-ATUALIZACOES.md).
 * O agente envia notas e sugestões; tudo cai na fila de revisão do painel (/admin/openbot) e só vai ao ar
 * depois que uma pessoa aprova. Token próprio (OPENBOT_INBOX_TOKEN), separado do token do Gravi.
 */
const MAX_BYTES = 256 * 1024;
const DAILY_LIMIT = Math.max(Number(process.env.OPENBOT_DAILY_LIMIT) || 200, 1);

function ipOf(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip");
}

const fail = (status: number, erro: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ formato: OPENBOT_FORMAT, erro, ...extra }, { status });

/** Barra tentativas repetidas e confere o token. Devolve a resposta de erro, ou null se pode seguir. */
async function guard(req: NextRequest) {
  const token = process.env.OPENBOT_INBOX_TOKEN;
  if (!token || token.length < 32) return fail(503, "Entrada do OpenBot desligada neste servidor.");
  const ip = ipOf(req);
  const rl = await authRateLimitStore().consume(`openbot:${ip ?? "sem-ip"}`, {
    window: 60,
    max: 30,
  });
  if (!rl.allowed) {
    const res = fail(429, "Muitas chamadas. Aguarde e tente de novo.");
    res.headers.set("Retry-After", String(rl.retryAfter ?? 60));
    return res;
  }
  if (!bearerMatches(req.headers.get("authorization"), token)) {
    await recordSecurityEvent("openbot_token_invalid", null, { path: "/api/openbot/envios" }, ip);
    return fail(401, "Token inválido.");
  }
  return null;
}

async function room() {
  const [today, pending] = await Promise.all([
    prisma.agentSubmission.count({
      where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    }),
    prisma.agentSubmission.count({ where: { status: "pending" } }),
  ]);
  return {
    today,
    pending,
    room: Math.max(Math.min(DAILY_LIMIT - today, INBOX_PENDING_LIMIT - pending), 0),
  };
}

/** Teste de conexão do agente: confere o token e mostra a situação da fila. */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const r = await room();
  return NextResponse.json({
    formato: OPENBOT_FORMAT,
    ok: true,
    itens_por_lote: OPENBOT_MAX_ITEMS,
    limite_diario: DAILY_LIMIT,
    recebidos_24h: r.today,
    aguardando_revisao: r.pending,
    cabem_agora: r.room,
  });
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  if (!(req.headers.get("content-type") ?? "").includes("application/json"))
    return fail(415, "Envie Content-Type: application/json.");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return fail(413, "Lote grande demais (máximo 256 KB).");
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BYTES) return fail(413, "Lote grande demais (máximo 256 KB).");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "JSON inválido.");
  }
  const m = await getMunicipality();
  if (!m) return fail(503, "Município não cadastrado.");

  const r = await room();
  const result = await processBatch(body, {
    room: r.room,
    blockedHosts: blockedHostsFromEnv(process.env.OPENBOT_BLOCKED_HOSTS),
    receive: (agent, item) => receiveSubmission(prisma, m.id, agent, item),
  });
  if (!result.ok) return fail(422, "Lote fora do formato.", { problemas: result.problems });

  const count = (s: string) => result.response.resultados.filter((x) => x.situacao === s).length;
  await recordAudit({
    actorId: null,
    action: "openbot.submit",
    entityType: "agent_submission",
    after: {
      agente: result.response.agente,
      recebidos: count("recebido"),
      atualizados: count("atualizado"),
      duplicados: count("duplicado"),
      recusados: count("recusado"),
    },
    ip: ipOf(req),
  });
  return NextResponse.json(result.response);
}
