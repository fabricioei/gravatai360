"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  PUBLIC_REPORT_STATUSES,
  publicAgencySchema,
  reportCategoryConfigSchema,
} from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { reportUrl } from "@/lib/reports";

export interface AdminFormState {
  ok: boolean;
  message?: string;
}

const id = z.string().min(1).max(64);

function refresh(r: { id: string; protocol: string | null }) {
  revalidatePath("/admin/meu-bairro");
  revalidatePath(`/admin/meu-bairro/${r.protocol ?? r.id}`);
  revalidatePath(reportUrl(r));
  revalidatePath("/meu-bairro");
}

const mediaSchema = z.object({
  mediaId: id,
  hidden: z.enum(["1", "0"]),
  reason: z.string().trim().max(200).optional(),
});

/**
 * Oculta ou volta a mostrar uma foto (rosto, placa, dado pessoal, conteúdo impróprio). A foto oculta
 * some do site e continua guardada para a equipe; a decisão fica na auditoria com o motivo.
 */
export async function setMediaHidden(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const d = mediaSchema.parse(Object.fromEntries(fd));
  const hidden = d.hidden === "1";
  if (hidden && (!d.reason || d.reason.length < 3)) throw new Error("Informe o motivo.");
  const m = await prisma.reportMedia.findUnique({
    where: { id: d.mediaId },
    include: { report: { select: { id: true, protocol: true } } },
  });
  if (!m) throw new Error("Foto não encontrada.");
  await prisma.reportMedia.update({ where: { id: m.id }, data: { hidden } });
  await recordAudit({
    actorId: viewer.user.id,
    action: hidden ? "report.media.hide" : "report.media.show",
    entityType: "report",
    entityId: m.reportId,
    before: { mediaId: m.id, hidden: m.hidden },
    after: { mediaId: m.id, hidden, reason: d.reason ?? null },
    ip: await clientIp(),
  });
  refresh(m.report);
}

const editSchema = z.object({
  reportId: id,
  title: z.string().trim().min(5, "Título: ao menos 5 caracteres.").max(90),
  description: z.string().trim().min(20, "Descrição: ao menos 20 caracteres.").max(2000),
  locationHint: z.string().trim().max(200).optional(),
  category: z.string().trim().max(60),
  neighborhoodId: z.string().trim().max(64).optional(),
  reason: z.string().trim().min(5, "Diga o motivo da correção.").max(300),
});

/**
 * Corrige a ocorrência (tirar dado pessoal do texto, categoria ou bairro errados). O texto anterior
 * fica só na auditoria, que é restrita à equipe.
 */
export async function editReport(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const viewer = await authorizeAction("moderation.review");
  const p = editSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ?? "Dados inválidos." };
  const d = p.data;
  const r = await prisma.citizenReport.findUnique({ where: { id: d.reportId } });
  if (!r) return { ok: false, message: "Ocorrência não encontrada." };
  const cat = await prisma.reportCategoryConfig.findUnique({ where: { slug: d.category } });
  if (!cat) return { ok: false, message: "Categoria inválida." };
  const nb = d.neighborhoodId
    ? await prisma.neighborhood.findFirst({
        where: { id: d.neighborhoodId, municipalityId: r.municipalityId },
        select: { id: true },
      })
    : null;
  if (d.neighborhoodId && !nb) return { ok: false, message: "Bairro inválido." };
  const after = {
    title: d.title,
    description: d.description,
    locationHint: d.locationHint || null,
    categoryId: cat.id,
    category: cat.legacyCategory,
    neighborhoodId: nb?.id ?? null,
  };
  await prisma.citizenReport.update({ where: { id: r.id }, data: after });
  await recordAudit({
    actorId: viewer.user.id,
    action: "report.edit",
    entityType: "report",
    entityId: r.id,
    before: {
      title: r.title,
      description: r.description,
      locationHint: r.locationHint,
      categoryId: r.categoryId,
      neighborhoodId: r.neighborhoodId,
    },
    after: { ...after, reason: d.reason },
    ip: await clientIp(),
  });
  refresh(r);
  return { ok: true, message: "Correção salva." };
}

const mergeSchema = z.object({ reportId: id, into: z.string().trim().min(3).max(64) });

/**
 * Junta uma ocorrência repetida à original: a repetida vira "Duplicada" com link para a original, e
 * os apoios passam para a original (sem contar duas vezes a mesma pessoa nem o autor da original).
 */
export async function mergeReport(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const d = mergeSchema.parse(Object.fromEntries(fd));
  const dup = await prisma.citizenReport.findUnique({ where: { id: d.reportId } });
  if (!dup || !(PUBLIC_REPORT_STATUSES as readonly string[]).includes(dup.status))
    throw new Error("Só ocorrências publicadas podem ser juntadas.");
  const original = await prisma.citizenReport.findFirst({
    where: {
      OR: [{ id: d.into }, { protocol: d.into.toUpperCase() }],
      status: { in: [...PUBLIC_REPORT_STATUSES] },
      municipalityId: dup.municipalityId,
    },
  });
  if (!original || original.id === dup.id)
    throw new Error("Informe o protocolo de outra ocorrência publicada.");
  let moved = 0;
  await prisma.$transaction(async (tx) => {
    const supporters = await tx.reportSupport.findMany({
      where: { reportId: dup.id },
      select: { userId: true },
    });
    const candidates = [...new Set([dup.userId, ...supporters.map((s) => s.userId)])].filter(
      (u) => u !== original.userId,
    );
    if (candidates.length) {
      const r = await tx.reportSupport.createMany({
        data: candidates.map((userId) => ({ reportId: original.id, userId })),
        skipDuplicates: true,
      });
      moved = r.count;
    }
    await tx.citizenReport.update({
      where: { id: dup.id },
      data: {
        status: "DUPLICATE",
        duplicateOfId: original.id,
        events: {
          create: {
            type: "DUPLICATE",
            actorUserId: viewer.user.id,
            body: `Mesmo problema da ocorrência ${original.protocol ?? original.id}. Acompanhe por lá.`,
          },
        },
      },
    });
    await tx.reportEvent.create({
      data: {
        reportId: original.id,
        type: "NOTE",
        actorUserId: viewer.user.id,
        body: `Ocorrência ${dup.protocol ?? dup.id}, sobre o mesmo problema, foi juntada a esta.`,
      },
    });
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "report.merge",
    entityType: "report",
    entityId: dup.id,
    before: { status: dup.status },
    after: { status: "DUPLICATE", duplicateOfId: original.id, supportsMoved: moved },
    ip: await clientIp(),
  });
  refresh(dup);
  refresh(original);
}

const categoryForm = z.object({
  id: z.string().max(64).optional(),
  name: z.string(),
  slug: z.string(),
  icon: z.string(),
  color: z.string(),
  sector: z.string().optional(),
  agencyId: z.string().optional(),
  active: z.string().optional(),
  sortOrder: z.string(),
});

/** Cria ou edita uma categoria. Categorias não são apagadas: desative para tirar do formulário. */
export async function saveCategory(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const viewer = await authorizeAction("content.edit");
  const raw = categoryForm.parse(Object.fromEntries(fd));
  const p = reportCategoryConfigSchema.safeParse({
    ...raw,
    sector: raw.sector?.trim() || undefined,
    agencyId: raw.agencyId?.trim() || undefined,
    active: raw.active === "1",
  });
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ?? "Dados inválidos." };
  const d = p.data;
  const clash = await prisma.reportCategoryConfig.findUnique({ where: { slug: d.slug } });
  if (clash && clash.id !== raw.id)
    return { ok: false, message: "Já existe uma categoria com esse endereço." };
  if (d.agencyId && !(await prisma.publicAgency.findUnique({ where: { id: d.agencyId } })))
    return { ok: false, message: "Órgão inválido." };
  const data = {
    name: d.name,
    slug: d.slug,
    icon: d.icon,
    color: d.color.toLowerCase(),
    sector: d.sector ?? null,
    agencyId: d.agencyId ?? null,
    active: d.active,
    sortOrder: d.sortOrder,
  };
  const before = raw.id
    ? await prisma.reportCategoryConfig.findUnique({ where: { id: raw.id } })
    : null;
  if (raw.id && !before) return { ok: false, message: "Categoria não encontrada." };
  const saved = before
    ? await prisma.reportCategoryConfig.update({ where: { id: before.id }, data })
    : await prisma.reportCategoryConfig.create({ data });
  await recordAudit({
    actorId: viewer.user.id,
    action: before ? "report.category.update" : "report.category.create",
    entityType: "report_category",
    entityId: saved.id,
    before: before
      ? {
          name: before.name,
          slug: before.slug,
          icon: before.icon,
          color: before.color,
          sector: before.sector,
          agencyId: before.agencyId,
          active: before.active,
          sortOrder: before.sortOrder,
        }
      : undefined,
    after: data,
    ip: await clientIp(),
  });
  revalidatePath("/admin/meu-bairro/categorias");
  revalidatePath("/meu-bairro");
  revalidatePath("/meu-bairro/novo");
  return { ok: true, message: before ? "Categoria atualizada." : "Categoria criada." };
}

const agencyForm = z.object({
  id: z.string().max(64).optional(),
  name: z.string(),
  acronym: z.string().optional(),
  channels: z.string().optional(),
  url: z.string().optional(),
  sourceUrl: z.string(),
  checkedAt: z.string(),
  active: z.string().optional(),
});

/**
 * Cria ou edita um órgão responsável. Exige a fonte oficial e a data da conferência: o site mostra
 * os dois ao morador. Órgãos não são apagados: desative para tirar do site.
 */
export async function saveAgency(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const viewer = await authorizeAction("content.edit");
  const raw = agencyForm.parse(Object.fromEntries(fd));
  const blank = (v?: string) => (v?.trim() ? v.trim() : undefined);
  const p = publicAgencySchema.safeParse({
    name: raw.name,
    acronym: blank(raw.acronym),
    channels: blank(raw.channels),
    url: blank(raw.url),
    sourceUrl: raw.sourceUrl,
    checkedAt: raw.checkedAt,
    active: raw.active === "1",
  });
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ?? "Dados inválidos." };
  const d = p.data;
  const data = {
    name: d.name,
    acronym: d.acronym ?? null,
    channels: d.channels ?? null,
    url: d.url ?? null,
    sourceUrl: d.sourceUrl,
    checkedAt: d.checkedAt,
    active: d.active,
  };
  const before = raw.id ? await prisma.publicAgency.findUnique({ where: { id: raw.id } }) : null;
  if (raw.id && !before) return { ok: false, message: "Órgão não encontrado." };
  const saved = before
    ? await prisma.publicAgency.update({ where: { id: before.id }, data })
    : await prisma.publicAgency.create({ data });
  await recordAudit({
    actorId: viewer.user.id,
    action: before ? "agency.update" : "agency.create",
    entityType: "public_agency",
    entityId: saved.id,
    before: before
      ? {
          name: before.name,
          acronym: before.acronym,
          channels: before.channels,
          url: before.url,
          sourceUrl: before.sourceUrl,
          checkedAt: before.checkedAt.toISOString().slice(0, 10),
          active: before.active,
        }
      : undefined,
    after: { ...data, checkedAt: d.checkedAt.toISOString().slice(0, 10) },
    ip: await clientIp(),
  });
  revalidatePath("/admin/meu-bairro/orgaos");
  revalidatePath("/admin/meu-bairro/categorias");
  revalidatePath("/meu-bairro/novo");
  return { ok: true, message: before ? "Órgão atualizado." : "Órgão cadastrado." };
}
