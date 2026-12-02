"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@g360/database";
import { emailSchema } from "@g360/shared";
import { getSession } from "@/lib/authz";
import { recordSecurityEvent, hashIp } from "@/lib/audit";

const schema = z.object({
  targetUrl: z.string().trim().min(1).max(500),
  description: z.string().trim().min(20, "Descreva o erro com ao menos 20 caracteres.").max(4000),
  evidenceUrl: z.union([z.url().max(500), z.literal("")]).optional(),
  email: z.union([emailSchema, z.literal("")]).optional(),
  website: z.string().max(0).optional(), // honeypot anti-bot
});

export type CorrectionState = { ok: boolean; message: string } | null;

/** Limite simples por IP: 5 pedidos/hora (contados no banco). */
async function tooMany(ipHash: string | null) {
  if (!ipHash) return false;
  const since = new Date(Date.now() - 3600_000);
  const n = await prisma.securityEvent.count({
    where: { kind: "correction_submitted", ipHash, createdAt: { gte: since } },
  });
  return n >= 5;
}

export async function submitCorrection(
  _prev: CorrectionState,
  fd: FormData,
): Promise<CorrectionState> {
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  if (parsed.data.website) return { ok: true, message: "Recebido." }; // bot: resposta neutra
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  const ipHash = hashIp(ip);
  if (await tooMany(ipHash))
    return { ok: false, message: "Muitos envios. Tente novamente mais tarde." };
  const session = await getSession();
  await prisma.correctionRequest.create({
    data: {
      requesterId: session?.user.id ?? null,
      requesterEmail: parsed.data.email || null,
      targetUrl: parsed.data.targetUrl,
      description: parsed.data.description,
      evidenceUrl: parsed.data.evidenceUrl || null,
    },
  });
  await recordSecurityEvent("correction_submitted", session?.user.id ?? null, undefined, ip);
  return {
    ok: true,
    message: "Pedido de correção registrado. Ele será analisado pela equipe editorial.",
  };
}
