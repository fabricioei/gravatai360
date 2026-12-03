"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, runLegislativeImport, type LegislativeImportResult } from "@g360/database";
import { parseLegislativeImport, type ImportIssue } from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { getMunicipality } from "@/lib/data";
import { parseUploadedJson } from "@/lib/json-upload";

const statusSchema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(["PUBLISHED", "AWAITING_REVIEW", "ARCHIVED"]),
});

function refuseDemo(origin: string) {
  if (origin === "DEMO" && process.env.NODE_ENV === "production")
    throw new Error("Dados de demonstração não podem ser publicados em produção.");
}

export async function setRepresentativeStatus(fd: FormData) {
  const viewer = await authorizeAction("representatives.manage", "content.publish");
  const { id, status } = statusSchema.parse(Object.fromEntries(fd));
  const before = await prisma.representative.findUniqueOrThrow({
    where: { id },
    select: { status: true, origin: true, slug: true, _count: { select: { terms: true } } },
  });
  if (status === "PUBLISHED") {
    refuseDemo(before.origin);
    if (before._count.terms === 0)
      throw new Error("Para publicar, o representante precisa de ao menos um mandato com fonte.");
  }
  await prisma.representative.update({
    where: { id },
    data: { status, ...(status === "PUBLISHED" ? { verifiedAt: new Date() } : {}) },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: `representative.status.${status.toLowerCase()}`,
    entityType: "representative",
    entityId: id,
    before: { status: before.status },
    after: { status },
    ip: await clientIp(),
  });
  revalidatePath("/admin/representantes");
  revalidatePath(`/admin/representantes/${id}`);
  revalidatePath(`/representantes/${before.slug}`);
  revalidatePath("/vereadores");
  revalidatePath("/prefeito");
}

export async function setProjectStatus(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const { id, status } = statusSchema.parse(Object.fromEntries(fd));
  const before = await prisma.legislativeProject.findUniqueOrThrow({
    where: { id },
    select: { status: true, origin: true },
  });
  if (status === "PUBLISHED") refuseDemo(before.origin);
  await prisma.legislativeProject.update({
    where: { id },
    data: { status, ...(status === "PUBLISHED" ? { publishedAt: new Date() } : {}) },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: `project.status.${status.toLowerCase()}`,
    entityType: "legislative_project",
    entityId: id,
    before: { status: before.status },
    after: { status },
    ip: await clientIp(),
  });
  revalidatePath("/admin/projetos");
  revalidatePath("/projetos-de-lei");
  revalidatePath(`/projetos-de-lei/${id}`);
}

/** Publica, volta para revisão ou arquiva uma lei ou um decreto importado. */
export async function setLawStatus(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const { id, status } = statusSchema.parse(Object.fromEntries(fd));
  const kind = fd.get("kind") === "decree" ? "decree" : "law";
  const before =
    kind === "law"
      ? await prisma.law.findUniqueOrThrow({
          where: { id },
          select: { status: true, origin: true },
        })
      : await prisma.decree.findUniqueOrThrow({
          where: { id },
          select: { status: true, origin: true },
        });
  if (status === "PUBLISHED") refuseDemo(before.origin);
  if (kind === "law") await prisma.law.update({ where: { id }, data: { status } });
  else await prisma.decree.update({ where: { id }, data: { status } });
  await recordAudit({
    actorId: viewer.user.id,
    action: `${kind}.status.${status.toLowerCase()}`,
    entityType: kind,
    entityId: id,
    before: { status: before.status },
    after: { status },
    ip: await clientIp(),
  });
  revalidatePath("/admin/leis");
  revalidatePath("/legislacao");
  revalidatePath("/politica");
  revalidatePath("/noticias");
}

const contactSchema = z.object({ id: z.string().min(1).max(64) });

/** Remove um canal (ex.: deixou de ser institucional). Registro completo fica na auditoria. */
export async function removeContact(fd: FormData) {
  const viewer = await authorizeAction("representatives.manage");
  const { id } = contactSchema.parse(Object.fromEntries(fd));
  const before = await prisma.representativeContact.findUniqueOrThrow({ where: { id } });
  await prisma.representativeContact.delete({ where: { id } });
  await recordAudit({
    actorId: viewer.user.id,
    action: "representative.contact.remove",
    entityType: "representative",
    entityId: before.representativeId,
    before: { ...before, verifiedAt: before.verifiedAt.toISOString() },
    ip: await clientIp(),
  });
  revalidatePath(`/admin/representantes/${before.representativeId}`);
}

const termSchema = z.object({ id: z.string().min(1).max(64), isActive: z.enum(["true", "false"]) });

export async function setTermActive(fd: FormData) {
  const viewer = await authorizeAction("representatives.manage");
  const { id, isActive } = termSchema.parse(Object.fromEntries(fd));
  const before = await prisma.representativeTerm.findUniqueOrThrow({ where: { id } });
  await prisma.representativeTerm.update({
    where: { id },
    data: { isActive: isActive === "true" },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "representative.term.active",
    entityType: "representative",
    entityId: before.representativeId,
    before: { termId: id, isActive: before.isActive },
    after: { termId: id, isActive: isActive === "true" },
    ip: await clientIp(),
  });
  revalidatePath(`/admin/representantes/${before.representativeId}`);
  revalidatePath("/vereadores");
  revalidatePath("/prefeito");
}

// ------------------------------------------------------------------ importação

export type ImportState =
  | null
  | { kind: "invalid"; issues: ImportIssue[] }
  | { kind: "result"; result: LegislativeImportResult };

const MAX_BYTES = 4 * 1024 * 1024;

export async function importLegislative(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const viewer = await authorizeAction("content.edit");
  const payload = String(fd.get("payload") ?? "");
  const mode = fd.get("mode") === "apply" ? "apply" : "simulate";
  if (!payload.trim())
    return { kind: "invalid", issues: [{ path: "", message: "Envie um arquivo JSON." }] };
  if (Buffer.byteLength(payload) > MAX_BYTES)
    return {
      kind: "invalid",
      issues: [{ path: "", message: "Arquivo maior que 4 MB: divida em lotes." }],
    };
  let raw: unknown;
  try {
    raw = parseUploadedJson(payload);
  } catch {
    return { kind: "invalid", issues: [{ path: "", message: "O arquivo não é um JSON válido." }] };
  }
  const parsed = parseLegislativeImport(raw);
  if (!parsed.ok) return { kind: "invalid", issues: parsed.issues };
  if (parsed.data.representatives.length > 0) await authorizeAction("representatives.manage"); // dados de pessoas exigem papel de administrador

  const m = await getMunicipality();
  if (!m)
    return {
      kind: "invalid",
      issues: [{ path: "", message: "Município não configurado (rode o seed)." }],
    };
  const result = await runLegislativeImport(prisma, {
    municipalityId: m.id,
    data: parsed.data,
    dryRun: mode !== "apply",
    actorId: viewer.user.id,
  });
  if (!result.dryRun && result.ok) {
    revalidatePath("/admin/representantes");
    revalidatePath("/admin/projetos");
    revalidatePath("/vereadores");
    revalidatePath("/projetos-de-lei");
  }
  return { kind: "result", result };
}

const bioSchema = z
  .object({
    id: z.string().min(1).max(64),
    bio: z.string().trim().max(1500, "A apresentação passa de 1.500 caracteres."),
    bioSourceUrl: z.string().trim().max(500),
  })
  .refine((v) => !v.bio || /^https:\/\/\S+$/.test(v.bioSourceUrl), {
    message: "Informe o endereço https da fonte da apresentação.",
  });

/**
 * Grava a apresentação (dados factuais) com a fonte. A fonte é obrigatória e aparece no perfil;
 * quando não é oficial (ex.: Wikipédia), o perfil diz isso. Perfil publicado volta para revisão.
 * Apresentação vazia apaga o texto e a fonte.
 */
export async function setRepresentativeBio(fd: FormData) {
  const viewer = await authorizeAction("representatives.manage");
  const { id, bio, bioSourceUrl } = bioSchema.parse(Object.fromEntries(fd));
  const before = await prisma.representative.findUniqueOrThrow({
    where: { id },
    select: { bio: true, bioSourceUrl: true, status: true, slug: true },
  });
  const after = { bio: bio || null, bioSourceUrl: bio ? bioSourceUrl : null };
  if (before.bio === after.bio && before.bioSourceUrl === after.bioSourceUrl) return;
  const backToReview = before.status === "PUBLISHED";
  await prisma.representative.update({
    where: { id },
    data: { ...after, ...(backToReview ? { status: "AWAITING_REVIEW" as const } : {}) },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "representative.bio.update",
    entityType: "representative",
    entityId: id,
    before: { bio: before.bio, bioSourceUrl: before.bioSourceUrl, status: before.status },
    after: { ...after, status: backToReview ? "AWAITING_REVIEW" : before.status },
    ip: await clientIp(),
  });
  revalidatePath(`/admin/representantes/${id}`);
  revalidatePath(`/representantes/${before.slug}`);
}
