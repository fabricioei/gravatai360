import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@g360/database";
import { RESCUE_UPDATES_FORMAT, rescueUpdatesBatchSchema } from "@g360/shared";
import { recordAudit, recordSecurityEvent } from "@/lib/audit";
import { bearerMatches } from "@/lib/openbot-inbox";
import { authRateLimitStore } from "@/lib/rate-limit-store";

export const dynamic = "force-dynamic";

/**
 * Monitor da campanha Gravataí pela Vida: o agente do OpenBot (mesmo token OPENBOT_INBOX_TOKEN) envia
 * novidades de fontes oficiais. Tudo entra como pendente em /admin/resgate/novidades e só aparece no
 * site depois que uma pessoa aprova. Contrato em docs/RESGATE-VOLUNTARIO.md.
 */
const MAX_BYTES = 64 * 1024;
const PENDING_LIMIT = 100;

const fail = (status: number, erro: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ formato: RESCUE_UPDATES_FORMAT, erro, ...extra }, { status });

const ipOf = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip");

export async function POST(req: NextRequest) {
  const token = process.env.OPENBOT_INBOX_TOKEN;
  if (!token || token.length < 32) return fail(503, "Entrada do OpenBot desligada neste servidor.");
  const ip = ipOf(req);
  const rl = await authRateLimitStore().consume(`openbot-resgate:${ip ?? "sem-ip"}`, {
    window: 60,
    max: 20,
  });
  if (!rl.allowed) return fail(429, "Muitas chamadas. Aguarde e tente de novo.");
  if (!bearerMatches(req.headers.get("authorization"), token)) {
    await recordSecurityEvent("openbot_token_invalid", null, { path: "/api/openbot/resgate" }, ip);
    return fail(401, "Token inválido.");
  }
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BYTES) return fail(413, "Lote grande demais (máximo 64 KB).");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "JSON inválido.");
  }
  const parsed = rescueUpdatesBatchSchema.safeParse(body);
  if (!parsed.success)
    return fail(422, "Lote fora do formato.", {
      problemas: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    });
  const pending = await prisma.rescueUpdate.count({ where: { status: "PENDING" } });
  let room = Math.max(PENDING_LIMIT - pending, 0);
  const resultados: { fonte_url: string; situacao: "recebido" | "duplicado" | "sem_espaco" }[] = [];
  for (const it of parsed.data.itens) {
    const dup = await prisma.rescueUpdate.findFirst({
      where: { sourceUrl: it.fonte_url, title: it.titulo },
      select: { id: true },
    });
    if (dup) {
      resultados.push({ fonte_url: it.fonte_url, situacao: "duplicado" });
      continue;
    }
    if (room <= 0) {
      resultados.push({ fonte_url: it.fonte_url, situacao: "sem_espaco" });
      continue;
    }
    await prisma.rescueUpdate.create({
      data: {
        title: it.titulo,
        summary: it.resumo,
        sourceUrl: it.fonte_url,
        sourceLabel: it.fonte_nome,
        documentUrl: it.documento_url ?? null,
      },
    });
    room--;
    resultados.push({ fonte_url: it.fonte_url, situacao: "recebido" });
  }
  await recordAudit({
    actorId: null,
    action: "openbot.rescue_updates",
    entityType: "rescue_update",
    after: { recebidos: resultados.filter((r) => r.situacao === "recebido").length },
    ip,
  });
  return NextResponse.json({ formato: RESCUE_UPDATES_FORMAT, resultados });
}
