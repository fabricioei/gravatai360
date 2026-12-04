import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { recordSecurityEvent } from "@/lib/audit";
import { bearerMatches } from "@/lib/openbot-inbox";
import { authRateLimitStore } from "@/lib/rate-limit-store";

export function ipOf(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip");
}

/**
 * Porta das rotas do OpenBot (token OPENBOT_INBOX_TOKEN): barra tentativas repetidas e confere o token.
 * Devolve a resposta de erro, ou null se pode seguir.
 */
export async function openbotGuard(
  req: NextRequest,
  opts: { format: string; path: string; bucket: string; max?: number },
) {
  const fail = (status: number, erro: string) =>
    NextResponse.json({ formato: opts.format, erro }, { status });
  const token = process.env.OPENBOT_INBOX_TOKEN;
  if (!token || token.length < 32) return fail(503, "Entrada do OpenBot desligada neste servidor.");
  const ip = ipOf(req);
  const rl = await authRateLimitStore().consume(`${opts.bucket}:${ip ?? "sem-ip"}`, {
    window: 60,
    max: opts.max ?? 30,
  });
  if (!rl.allowed) {
    const res = fail(429, "Muitas chamadas. Aguarde e tente de novo.");
    res.headers.set("Retry-After", String(rl.retryAfter ?? 60));
    return res;
  }
  if (!bearerMatches(req.headers.get("authorization"), token)) {
    await recordSecurityEvent("openbot_token_invalid", null, { path: opts.path }, ip);
    return fail(401, "Token inválido.");
  }
  return null;
}
