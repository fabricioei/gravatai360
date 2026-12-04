"use server";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  RESCUE,
  RESCUE_CONSENT_VERSION,
  RESCUE_FORMATS,
  looksAutomated,
  neighborhoodKey,
  rescueMessageSchema,
  rescueSignatureSchema,
  rescueSuggestionSchema,
} from "@g360/shared";
import { clientIp } from "@/lib/admin-auth";
import { hashIp, recordSecurityEvent } from "@/lib/audit";
import { mailMode, sendMail } from "@/lib/mail";
import {
  DEFAULT_CAMPAIGN,
  deviceHash,
  emailHash,
  campaignPublished,
  getSetting,
  hashToken,
  newToken,
  rescueUrl,
} from "@/lib/resgate";
import { storage } from "@/lib/storage";

export type FormState = {
  ok: boolean;
  message: string;
  field?: string;
  /** Link privado para a pessoa remover o que enviou. */
  removeUrl?: string;
} | null;

/** Limite por IP numa janela, contado nos eventos de segurança (sem guardar IP em claro). */
async function tooMany(kind: string, ipHash: string | null, max: number, windowMs = 3600_000) {
  if (!ipHash) return false;
  // Testes automáticos enviam muito a partir do mesmo IP; em produção valem os limites do código.
  const override = Number(process.env.RESCUE_RATE_MAX_PER_HOUR);
  if (override > 0) max = override;
  const n = await prisma.securityEvent.count({
    where: { kind, ipHash, createdAt: { gte: new Date(Date.now() - windowMs) } },
  });
  return n >= max;
}

function firstIssue(e: z.ZodError): { message: string; field?: string } {
  const issue = e.issues[0];
  return {
    message: issue?.message ?? "Confira os dados.",
    field: issue?.path[0] ? String(issue.path[0]) : undefined,
  };
}

const CONFIRM_HOURS = 48;
const RESEND_AFTER_MS = 10 * 60_000;
const NEUTRAL =
  "Pronto! Enviamos um link de confirmação para o seu e-mail. A assinatura só conta depois que você abrir o link. Se não chegar em alguns minutos, olhe a caixa de spam.";

function confirmationMail(to: string, name: string, confirm: string, revoke: string) {
  return {
    to,
    subject: "Confirme sua assinatura: resgate voluntário em Gravataí",
    text:
      `Olá, ${name}.\n\nRecebemos sua assinatura em "${RESCUE.petitionTitle}".\n\n` +
      `Para confirmar, abra o link abaixo (vale por ${CONFIRM_HOURS} horas):\n\n${confirm}\n\n` +
      `Se mudar de ideia, a qualquer momento você pode retirar a assinatura e apagar seus dados por este link:\n\n${revoke}\n\n` +
      `Seu e-mail serve só para confirmar a assinatura e não aparece no site. ` +
      `Depois da confirmação, ele é apagado e guardamos apenas um código que impede assinatura repetida.` +
      `\n\n—\nGravataí360 · plataforma independente e apartidária de Gravataí/RS.\n` +
      `Se você não fez esta assinatura, ignore esta mensagem: sem confirmação ela não conta.`,
  };
}

/** Abaixo-assinado: cria a assinatura pendente e envia o link de confirmação. */
export async function signPetition(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await campaignPublished()))
    return { ok: false, message: "A campanha está fora do ar no momento." };
  const campaign = await getSetting("campaign", DEFAULT_CAMPAIGN);
  if (!campaign.petitionOpen)
    return { ok: false, message: "O abaixo-assinado não está recebendo novas assinaturas." };
  if (mailMode() === "desligado")
    return {
      ok: false,
      message:
        "A confirmação por e-mail está temporariamente indisponível, então ainda não dá para assinar. Tente novamente mais tarde.",
    };
  const parsed = rescueSignatureSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };
  const input = parsed.data;
  if (looksAutomated(input)) return { ok: true, message: NEUTRAL };

  const ip = await clientIp();
  const ipHash = hashIp(ip);
  if (await tooMany("rescue_signature", ipHash, 10))
    return { ok: false, message: "Muitas assinaturas a partir desta conexão. Tente mais tarde." };
  await recordSecurityEvent("rescue_signature", null, undefined, ip);

  const hash = emailHash(input.email);
  const existing = await prisma.rescueSignature.findUnique({ where: { emailHash: hash } });
  // Resposta igual para e-mail novo, pendente ou já confirmado: ninguém descobre quem assinou.
  if (existing?.confirmedAt) return { ok: true, message: NEUTRAL };
  if (existing?.confirmSentAt && Date.now() - existing.confirmSentAt.getTime() < RESEND_AFTER_MS)
    return { ok: true, message: NEUTRAL };

  const confirm = newToken();
  const revoke = newToken();
  const data = {
    name: input.name,
    neighborhood: input.neighborhood,
    neighborhoodKey: neighborhoodKey(input.neighborhood),
    email: input.email,
    message: input.message || null,
    publishName: input.publishName,
    consentVersion: RESCUE_CONSENT_VERSION,
    consentAt: new Date(),
    confirmTokenHash: confirm.hash,
    confirmExpiresAt: new Date(Date.now() + CONFIRM_HOURS * 3600_000),
    confirmSentAt: new Date(),
    revokeTokenHash: revoke.hash,
    ipHash,
  };
  if (existing) await prisma.rescueSignature.update({ where: { id: existing.id }, data });
  else await prisma.rescueSignature.create({ data: { ...data, emailHash: hash } });

  try {
    await sendMail(
      confirmationMail(
        input.email,
        input.name.split(" ")[0] ?? input.name,
        rescueUrl(`/confirmar?t=${confirm.token}`),
        rescueUrl(`/revogar?t=${revoke.token}`),
      ),
    );
  } catch (e) {
    console.error("Falha ao enviar confirmação do abaixo-assinado", (e as Error).message);
    return {
      ok: false,
      message: "Não conseguimos enviar o e-mail de confirmação agora. Tente de novo em instantes.",
    };
  }
  return { ok: true, message: NEUTRAL };
}

const tokenSchema = z.string().min(20).max(64);

/** Confirma a assinatura (botão na página do link, para robôs de e-mail não confirmarem sozinhos). */
export async function confirmSignature(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = tokenSchema.safeParse(fd.get("t"));
  if (!t.success) return { ok: false, message: "Link inválido." };
  const row = await prisma.rescueSignature.findUnique({
    where: { confirmTokenHash: hashToken(t.data) },
  });
  if (!row) return { ok: false, message: "Este link já foi usado ou não existe mais." };
  if (row.confirmExpiresAt && row.confirmExpiresAt < new Date())
    return { ok: false, message: "Este link venceu. Assine de novo para receber outro." };
  // Confirmada: o e-mail em claro é apagado; fica só o hash que impede assinatura repetida.
  await prisma.rescueSignature.update({
    where: { id: row.id },
    data: { confirmedAt: new Date(), confirmTokenHash: null, confirmExpiresAt: null, email: null },
  });
  return { ok: true, message: "Assinatura confirmada. Obrigado por apoiar!" };
}

/** Revoga o consentimento: apaga a assinatura e os dados dela. */
export async function revokeSignature(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = tokenSchema.safeParse(fd.get("t"));
  if (!t.success) return { ok: false, message: "Link inválido." };
  const row = await prisma.rescueSignature.findUnique({
    where: { revokeTokenHash: hashToken(t.data) },
    select: { id: true },
  });
  if (!row) return { ok: false, message: "Esta assinatura já foi retirada ou não existe." };
  await prisma.rescueSignature.delete({ where: { id: row.id } });
  await recordSecurityEvent("rescue_signature_revoked", null, { id: row.id });
  return {
    ok: true,
    message: "Pronto. Sua assinatura foi retirada e seus dados foram apagados.",
  };
}

const PHOTO_MAX = 6 * 1024 * 1024;

/** Recado no mural (moderado). A foto, com autorização específica, é regravada sem metadados. */
export async function postMessage(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await campaignPublished()))
    return { ok: false, message: "A campanha está fora do ar no momento." };
  const entries = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));
  const parsed = rescueMessageSchema.safeParse(entries);
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };
  const input = parsed.data;
  if (looksAutomated(input)) return { ok: true, message: "Recebido." };

  const ip = await clientIp();
  const ipHash = hashIp(ip);
  if (await tooMany("rescue_message", ipHash, 5))
    return { ok: false, message: "Muitos recados a partir desta conexão. Tente mais tarde." };

  const file = fd.get("photo");
  let photoKey: string | null = null;
  if (input.photoConsent) {
    if (!(file instanceof File) || file.size === 0)
      return {
        ok: false,
        field: "photo",
        message: "Crie sua imagem com a moldura antes de enviar a foto ao mural.",
      };
    if (file.size > PHOTO_MAX || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
      return { ok: false, field: "photo", message: "Imagem inválida ou grande demais." };
    try {
      const body = await sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 1080 * 1920 * 2,
        failOn: "error",
      })
        .resize({ width: 1080, height: 1080, fit: "cover", position: "top" })
        .webp({ quality: 82 })
        .toBuffer();
      photoKey = `resgate/${randomBytes(16).toString("hex")}.webp`;
      await storage().put(photoKey, body, "image/webp");
    } catch {
      return { ok: false, field: "photo", message: "Não foi possível ler a imagem." };
    }
  }
  await recordSecurityEvent("rescue_message", null, undefined, ip);
  const remove = newToken();
  await prisma.rescueMessage.create({
    data: {
      name: input.name || null,
      neighborhood: input.neighborhood || null,
      supportFor: input.supportFor,
      message: input.message || null,
      photoKey,
      photoConsent: Boolean(photoKey),
      publishConsent: true,
      removeTokenHash: remove.hash,
      ipHash,
    },
  });
  return {
    ok: true,
    message:
      "Recado recebido! Ele aparece no mural depois da moderação. Guarde o link abaixo se quiser apagar o recado depois.",
    removeUrl: rescueUrl(`/remover?t=${remove.token}`),
  };
}

/** Apaga um recado (e a foto) pelo link privado entregue a quem enviou. */
export async function removeMessage(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = tokenSchema.safeParse(fd.get("t"));
  if (!t.success) return { ok: false, message: "Link inválido." };
  const row = await prisma.rescueMessage.findUnique({
    where: { removeTokenHash: hashToken(t.data) },
  });
  if (!row) return { ok: false, message: "Este recado já foi apagado ou não existe." };
  await prisma.rescueMessage.delete({ where: { id: row.id } });
  if (row.photoKey)
    await storage()
      .remove(row.photoKey)
      .catch(() => {});
  return { ok: true, message: "Recado e foto apagados." };
}

const deviceSchema = z.object({
  deviceId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  frame: z.string().max(60).optional(),
  format: z.enum(Object.keys(RESCUE_FORMATS) as [string, ...string[]]).optional(),
});

/**
 * Conta um apoiador único quando a imagem é baixada ou compartilhada. Só um código anônimo do
 * aparelho (com hash): nem a foto nem o nome passam pelo servidor.
 */
export async function countSupporter(input: {
  deviceId: string;
  frame?: string;
  format?: string;
}): Promise<{ ok: boolean }> {
  if (!(await campaignPublished())) return { ok: false };
  const parsed = deviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const ip = await clientIp();
  const ipHash = hashIp(ip);
  if (await tooMany("rescue_device", ipHash, 30)) return { ok: false };
  const key = deviceHash(parsed.data.deviceId);
  const created = await prisma.rescueSupporterDevice
    .create({
      data: { deviceHash: key, frameSlug: parsed.data.frame, format: parsed.data.format },
    })
    .then(() => true)
    .catch(() => false); // já contado
  if (created) await recordSecurityEvent("rescue_device", null, undefined, ip);
  return { ok: true };
}

/** Sugestão para "Como podemos resolver?" (moderada antes de aparecer). */
export async function suggestSolution(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await campaignPublished()))
    return { ok: false, message: "A campanha está fora do ar no momento." };
  const parsed = rescueSuggestionSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };
  const input = parsed.data;
  if (looksAutomated(input)) return { ok: true, message: "Recebido." };
  const ip = await clientIp();
  const ipHash = hashIp(ip);
  if (await tooMany("rescue_suggestion", ipHash, 5))
    return { ok: false, message: "Muitas sugestões a partir desta conexão. Tente mais tarde." };
  await recordSecurityEvent("rescue_suggestion", null, undefined, ip);
  await prisma.rescueSuggestion.create({
    data: {
      pillar: input.pillar,
      authorKind: input.authorKind,
      name: input.name || null,
      organization: input.organization || null,
      text: input.text,
      publishName: input.publishName,
      ipHash,
    },
  });
  return {
    ok: true,
    message: "Sugestão recebida. A equipe analisa e, se aprovada, ela aparece nesta seção.",
  };
}
