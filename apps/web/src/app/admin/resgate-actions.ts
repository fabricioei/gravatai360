"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, type Prisma } from "@g360/database";
import { RESCUE_FRAME_THEMES, neighborhoodKey } from "@g360/shared";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import {
  DEFAULT_CAMPAIGN,
  DEFAULT_PROPOSAL,
  getSetting,
  saveSetting,
  type CampaignSettings,
  type ProposalSettings,
} from "@/lib/resgate";
import { storage } from "@/lib/storage";

const id = z.string().min(1).max(64);
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const optUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https:\/\//.test(v), "Use um endereço que comece com https://");
const optDate = z
  .string()
  .optional()
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), "Data inválida.");

function refresh() {
  revalidatePath("/resgate-voluntario");
  revalidatePath("/admin/resgate", "layout");
}

async function audit(
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
) {
  await recordAudit({
    actorId,
    action,
    entityType,
    entityId,
    before: before as Prisma.InputJsonValue | undefined,
    after: after as Prisma.InputJsonValue | undefined,
    ip: await clientIp(),
  });
}

// ——— Moderação ———

const decision = z.object({ id, decision: z.enum(["approve", "reject"]) });

/** Aprova ou recusa um recado do mural. Recusar apaga a foto do armazenamento. */
export async function moderateRescueMessage(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const input = decision.parse(Object.fromEntries(fd));
  const before = await prisma.rescueMessage.findUniqueOrThrow({ where: { id: input.id } });
  const approved = input.decision === "approve";
  await prisma.rescueMessage.update({
    where: { id: input.id },
    data: {
      moderation: approved ? "APPROVED" : "REJECTED",
      moderatedById: viewer.user.id,
      moderatedAt: new Date(),
      ...(approved ? {} : { photoKey: null, photoConsent: false }),
    },
  });
  if (!approved && before.photoKey)
    await storage()
      .remove(before.photoKey)
      .catch(() => {});
  await audit(viewer.user.id, `rescue.message.${input.decision}`, "rescue_message", input.id, {
    moderation: before.moderation,
  });
  refresh();
}

/** Mensagem opcional do abaixo-assinado: só aparece no mural se aprovada. */
export async function moderateSignatureMessage(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const input = decision.parse(Object.fromEntries(fd));
  await prisma.rescueSignature.update({
    where: { id: input.id },
    data: { messageModeration: input.decision === "approve" ? "APPROVED" : "REJECTED" },
  });
  await audit(
    viewer.user.id,
    `rescue.signature_message.${input.decision}`,
    "rescue_signature",
    input.id,
  );
  refresh();
}

/** Corrige a grafia do bairro de uma assinatura (junta grafias diferentes do mesmo bairro). */
export async function fixSignatureNeighborhood(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const input = z
    .object({ id, neighborhood: z.string().trim().min(2).max(80) })
    .parse(Object.fromEntries(fd));
  const before = await prisma.rescueSignature.findUniqueOrThrow({
    where: { id: input.id },
    select: { neighborhood: true },
  });
  await prisma.rescueSignature.update({
    where: { id: input.id },
    data: {
      neighborhood: input.neighborhood,
      neighborhoodKey: neighborhoodKey(input.neighborhood),
    },
  });
  await audit(
    viewer.user.id,
    "rescue.signature.neighborhood",
    "rescue_signature",
    input.id,
    before,
    {
      neighborhood: input.neighborhood,
    },
  );
  refresh();
}

/** Remove assinatura (ex.: pedido do titular por outro canal, ou fraude comprovada). */
export async function deleteSignature(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const input = z
    .object({ id, reason: z.string().trim().min(5).max(300) })
    .parse(Object.fromEntries(fd));
  await prisma.rescueSignature.delete({ where: { id: input.id } });
  await audit(viewer.user.id, "rescue.signature.delete", "rescue_signature", input.id, undefined, {
    reason: input.reason,
  });
  refresh();
}

// ——— Molduras ———

const frameSchema = z.object({
  id: z.string().max(64).optional(),
  phrase: z.string().trim().min(3).max(60),
  tagline: opt(60),
  theme: z.enum(RESCUE_FRAME_THEMES),
  sortOrder: z.coerce.number().int().min(0).max(999),
  active: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "moldura"
  );
}

export async function saveRescueFrame(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const input = frameSchema.parse(Object.fromEntries(fd));
  const data = {
    phrase: input.phrase,
    tagline: input.tagline,
    theme: input.theme,
    sortOrder: input.sortOrder,
    active: input.active,
  };
  if (input.id) {
    const before = await prisma.rescueFrame.findUniqueOrThrow({ where: { id: input.id } });
    await prisma.rescueFrame.update({ where: { id: input.id }, data });
    await audit(viewer.user.id, "rescue.frame.update", "rescue_frame", input.id, before, data);
  } else {
    let slug = slugify(input.phrase);
    if (await prisma.rescueFrame.findUnique({ where: { slug } }))
      slug = `${slug}-${Date.now() % 10000}`;
    const row = await prisma.rescueFrame.create({ data: { ...data, slug } });
    await audit(viewer.user.id, "rescue.frame.create", "rescue_frame", row.id, undefined, data);
  }
  refresh();
}

// ——— Linha do tempo ———

const stepSchema = z.object({
  id,
  title: z.string().trim().min(3).max(120),
  description: opt(1000),
  status: z.enum(["DONE", "IN_PROGRESS", "PENDING", "AWAITING_DEFINITION"]),
  date: optDate,
  dateNote: opt(120),
  sourceUrl: optUrl,
  sourceLabel: opt(120),
  documentUrl: optUrl,
  documentLabel: opt(120),
});

/**
 * Atualiza uma etapa. Concluída ou em andamento exige fonte: nenhuma etapa avança sem documento
 * público que comprove.
 */
export async function saveTimelineStep(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const input = stepSchema.parse(Object.fromEntries(fd));
  if ((input.status === "DONE" || input.status === "IN_PROGRESS") && !input.sourceUrl)
    throw new Error("Para marcar como concluída ou em andamento, informe a fonte (link https).");
  if (input.status === "DONE" && !input.date && !input.dateNote)
    throw new Error("Etapa concluída precisa de data (ou de uma observação sobre a data).");
  const { id: stepId, ...data } = input;
  const before = await prisma.rescueTimelineStep.findUniqueOrThrow({ where: { id: stepId } });
  await prisma.rescueTimelineStep.update({
    where: { id: stepId },
    data: { ...data, updatedById: viewer.user.id },
  });
  await audit(
    viewer.user.id,
    "rescue.timeline.update",
    "rescue_timeline_step",
    stepId,
    before,
    data,
  );
  refresh();
}

// ——— Configurações e Projeto de Lei ———

export async function saveProposalSettings(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const input = z
    .object({
      projectId: opt(64),
      protocolNumber: opt(60),
      officialUrl: optUrl,
      fullTextUrl: optUrl,
      justificationUrl: optUrl,
      statusText: opt(160),
      statusSourceUrl: optUrl,
      costText: z.string().trim().min(20).max(1500),
    })
    .parse(Object.fromEntries(fd));
  if (input.statusText && !input.statusSourceUrl)
    throw new Error("Informe a fonte da situação atual.");
  if (input.projectId) {
    const exists = await prisma.legislativeProject.findUnique({
      where: { id: input.projectId },
      select: { id: true },
    });
    if (!exists) throw new Error("Projeto de lei não encontrado no módulo legislativo.");
  }
  const before = await getSetting("proposal", DEFAULT_PROPOSAL);
  const next: ProposalSettings = { ...before, ...input };
  await saveSetting("proposal", next, viewer.user.id);
  await audit(
    viewer.user.id,
    "rescue.settings.proposal",
    "rescue_setting",
    "proposal",
    before,
    next,
  );
  refresh();
}

export async function saveCampaignSettings(fd: FormData) {
  const viewer = await authorizeAction("settings.manage");
  const input = z
    .object({
      partnerUrl: optUrl,
      partnerLabel: opt(80),
      published: z
        .string()
        .optional()
        .transform((v) => v === "on"),
      petitionOpen: z
        .string()
        .optional()
        .transform((v) => v === "on"),
      heroImageUrl: optUrl,
      heroImageAlt: opt(200),
      heroImageCredit: opt(120),
    })
    .parse(Object.fromEntries(fd));
  if (input.heroImageUrl && (!input.heroImageAlt || !input.heroImageCredit))
    throw new Error("Foto da primeira dobra precisa de descrição e de crédito (autorização).");
  const before = await getSetting("campaign", DEFAULT_CAMPAIGN);
  const next: CampaignSettings = { ...before, ...input };
  await saveSetting("campaign", next, viewer.user.id);
  await audit(
    viewer.user.id,
    "rescue.settings.campaign",
    "rescue_setting",
    "campaign",
    before,
    next,
  );
  refresh();
}

// ——— Vereadores (posicionamento público documentado) ———

const positionSchema = z.object({
  representativeId: id,
  stance: z.enum(["SUPPORT", "AGAINST", "NONE_FOUND", "AWAITING_VOTE"]),
  statement: opt(600),
  sourceUrl: optUrl,
  sourceLabel: opt(120),
  statedAt: optDate,
});

/** Apoio ou contrário declarado só com fonte pública e data. */
export async function saveRepPosition(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const input = positionSchema.parse(Object.fromEntries(fd));
  if (
    (input.stance === "SUPPORT" || input.stance === "AGAINST") &&
    (!input.sourceUrl || !input.statedAt)
  )
    throw new Error(
      "Apoio ou contrário declarado exige fonte pública (link) e data da manifestação.",
    );
  const { representativeId, ...data } = input;
  const before = await prisma.rescueRepPosition.findUnique({ where: { representativeId } });
  await prisma.rescueRepPosition.upsert({
    where: { representativeId },
    create: { representativeId, ...data, updatedById: viewer.user.id },
    update: { ...data, updatedById: viewer.user.id },
  });
  await audit(
    viewer.user.id,
    "rescue.position.update",
    "rescue_rep_position",
    representativeId,
    before,
    data,
  );
  refresh();
}

// ——— Compromissos ———

/** Linhas "AAAA-MM-DD | texto | https://fonte" viram a lista de atualizações. */
function parseUpdates(raw: string | undefined) {
  if (!raw?.trim()) return [];
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((l) => {
      const [date = "", text = "", sourceUrl = ""] = l.split("|").map((p) => p.trim());
      if (!text) throw new Error(`Atualização sem texto: "${l}"`);
      if (sourceUrl && !/^https:\/\//.test(sourceUrl))
        throw new Error(`Fonte da atualização precisa começar com https://: "${l}"`);
      return {
        date: date.slice(0, 20),
        text: text.slice(0, 400),
        sourceUrl: sourceUrl || undefined,
      };
    });
}

const commitmentSchema = z.object({
  id: z.string().max(64).optional(),
  title: z.string().trim().min(5).max(200),
  authority: z.string().trim().min(3).max(160),
  announcedAt: optDate,
  deadline: optDate,
  deadlineLabel: opt(120),
  sourceUrl: z
    .string()
    .trim()
    .regex(/^https:\/\//, "Fonte documental obrigatória (https://)")
    .max(500),
  sourceLabel: opt(120),
  status: z.enum(["FULFILLED", "IN_PROGRESS", "AWAITING_RESPONSE", "DEADLINE_PASSED_UNPROVEN"]),
  updates: z.string().max(8000).optional(),
  published: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export async function saveCommitment(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const { id: cid, updates, ...rest } = commitmentSchema.parse(Object.fromEntries(fd));
  if (rest.status === "DEADLINE_PASSED_UNPROVEN" && !rest.deadline)
    throw new Error("'Prazo encerrado' exige a data do prazo anunciado.");
  if (rest.status === "DEADLINE_PASSED_UNPROVEN" && rest.deadline && rest.deadline > new Date())
    throw new Error("O prazo informado ainda não terminou.");
  const data = { ...rest, updates: parseUpdates(updates) };
  if (cid) {
    const before = await prisma.rescueCommitment.findUniqueOrThrow({ where: { id: cid } });
    await prisma.rescueCommitment.update({ where: { id: cid }, data });
    await audit(viewer.user.id, "rescue.commitment.update", "rescue_commitment", cid, before, data);
  } else {
    const row = await prisma.rescueCommitment.create({ data });
    await audit(
      viewer.user.id,
      "rescue.commitment.create",
      "rescue_commitment",
      row.id,
      undefined,
      data,
    );
  }
  refresh();
}

// ——— Documentos ———

const docSchema = z.object({
  id: z.string().max(64).optional(),
  title: z.string().trim().min(5).max(200),
  category: z.enum([
    "BILL",
    "HEARING_MINUTES",
    "COURT_DECISION",
    "LEGAL_OPINION",
    "NEWS",
    "OFFICIAL_NOTE",
    "REGULARIZATION",
    "PARTICIPATION_REPORT",
    "OTHER",
  ]),
  date: optDate,
  url: z
    .string()
    .trim()
    .regex(/^https:\/\//, "Link do documento precisa começar com https://")
    .max(500),
  sourceLabel: z.string().trim().min(2).max(120),
  summary: opt(800),
  published: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export async function saveRescueDocument(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const { id: did, ...data } = docSchema.parse(Object.fromEntries(fd));
  if (did) {
    const before = await prisma.rescueDocument.findUniqueOrThrow({ where: { id: did } });
    await prisma.rescueDocument.update({ where: { id: did }, data });
    await audit(viewer.user.id, "rescue.document.update", "rescue_document", did, before, data);
  } else {
    let slug = slugify(data.title);
    if (await prisma.rescueDocument.findUnique({ where: { slug } }))
      slug = `${slug}-${Date.now() % 100000}`;
    const row = await prisma.rescueDocument.create({ data: { ...data, slug } });
    await audit(
      viewer.user.id,
      "rescue.document.create",
      "rescue_document",
      row.id,
      undefined,
      data,
    );
  }
  refresh();
}

// ——— Indicadores ———

const indicatorSchema = z.object({
  key: z.string().min(1).max(40),
  value: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/\./g, "").replace(",", ".") : null))
    .refine((v) => v === null || /^-?\d+(\.\d{1,2})?$/.test(v), "Valor numérico inválido."),
  source: opt(160),
  sourceUrl: optUrl,
  period: opt(80),
  methodology: opt(800),
  published: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

/** Indicador publicado exige valor, fonte, período e metodologia. */
export async function saveRescueIndicator(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const { key, ...data } = indicatorSchema.parse(Object.fromEntries(fd));
  if (data.published && (!data.value || !data.source || !data.period || !data.methodology))
    throw new Error("Para publicar, informe valor, fonte, período de referência e metodologia.");
  const before = await prisma.rescueIndicator.findUniqueOrThrow({ where: { key } });
  await prisma.rescueIndicator.update({ where: { key }, data });
  await audit(viewer.user.id, "rescue.indicator.update", "rescue_indicator", key, before, data);
  refresh();
}

// ——— Sugestões ———

export async function moderateSuggestion(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const input = z
    .object({ id, decision: z.enum(["approve", "reject"]), adminNote: opt(500) })
    .parse(Object.fromEntries(fd));
  await prisma.rescueSuggestion.update({
    where: { id: input.id },
    data: {
      moderation: input.decision === "approve" ? "APPROVED" : "REJECTED",
      adminNote: input.adminNote,
    },
  });
  await audit(viewer.user.id, `rescue.suggestion.${input.decision}`, "rescue_suggestion", input.id);
  refresh();
}

// ——— Novidades (monitor) ———

export async function reviewRescueUpdate(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const input = z
    .object({ id, decision: z.enum(["approve", "reject"]) })
    .parse(Object.fromEntries(fd));
  await prisma.rescueUpdate.update({
    where: { id: input.id },
    data: {
      status: input.decision === "approve" ? "APPROVED" : "REJECTED",
      reviewedById: viewer.user.id,
      reviewedAt: new Date(),
    },
  });
  await audit(viewer.user.id, `rescue.update.${input.decision}`, "rescue_update", input.id);
  refresh();
}

export async function addRescueUpdate(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const data = z
    .object({
      title: z.string().trim().min(8).max(200),
      summary: z.string().trim().min(20).max(1000),
      sourceUrl: z.string().trim().url().startsWith("https://"),
      sourceLabel: z.string().trim().min(2).max(120),
      documentUrl: optUrl,
    })
    .parse(Object.fromEntries(fd));
  const row = await prisma.rescueUpdate.create({
    data: { ...data, status: "APPROVED", reviewedById: viewer.user.id, reviewedAt: new Date() },
  });
  await audit(viewer.user.id, "rescue.update.create", "rescue_update", row.id, undefined, data);
  refresh();
}
