"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, type Prisma } from "@g360/database";
import { parseIptuRule } from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { getMunicipality } from "@/lib/data";
import { parseUploadedJson } from "@/lib/json-upload";

export interface TaxRuleImportState {
  ok: boolean;
  message?: string;
  issues?: { path: string; message: string }[];
}

/** Cadastra uma nova versão de regra de IPTU (sempre "Aguardando revisão"). */
export async function importTaxRule(
  _prev: TaxRuleImportState,
  fd: FormData,
): Promise<TaxRuleImportState> {
  const viewer = await authorizeAction("content.edit");
  const payload = String(fd.get("payload") ?? "");
  if (payload.length > 1_000_000) return { ok: false, message: "Arquivo maior que 1 MB." };
  let json: unknown;
  try {
    json = parseUploadedJson(payload);
  } catch {
    return { ok: false, message: "O conteúdo não é um JSON válido." };
  }
  const parsed = parseIptuRule(json);
  if (!parsed.ok) return { ok: false, message: "A regra tem problemas.", issues: parsed.issues };
  const m = await getMunicipality();
  if (!m) return { ok: false, message: "Município não configurado." };
  const r = parsed.data;
  const last = await prisma.taxRule.findFirst({
    where: { municipalityId: m.id, tax: "IPTU", fiscalYear: r.fiscalYear },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const rule = await prisma.taxRule.create({
    data: {
      municipalityId: m.id,
      tax: "IPTU",
      fiscalYear: r.fiscalYear,
      version: (last?.version ?? 0) + 1,
      name: r.name,
      parameters: r as unknown as Prisma.InputJsonValue,
      legalBasis: r.legalBasis,
      legalBasisUrl: r.legalBasisUrl,
      effectiveFrom: new Date(`${r.effectiveFrom}T00:00:00Z`),
      status: "AWAITING_REVIEW",
    },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "tax_rule.import",
    entityType: "tax_rule",
    entityId: rule.id,
    after: { fiscalYear: r.fiscalYear, version: rule.version, legalBasis: r.legalBasis },
    ip: await clientIp(),
  });
  revalidatePath("/admin/impostos");
  return {
    ok: true,
    message: `Regra ${r.fiscalYear} versão ${rule.version} cadastrada. Revise e publique abaixo.`,
  };
}

const statusSchema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(["PUBLISHED", "AWAITING_REVIEW", "ARCHIVED"]),
});

/** Publicar uma regra arquiva a publicada anterior do mesmo exercício (uma vigente por ano). */
export async function setTaxRuleStatus(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const { id, status } = statusSchema.parse(Object.fromEntries(fd));
  const before = await prisma.taxRule.findUniqueOrThrow({ where: { id } });
  await prisma.$transaction(async (tx) => {
    if (status === "PUBLISHED") {
      await tx.taxRule.updateMany({
        where: {
          municipalityId: before.municipalityId,
          tax: before.tax,
          fiscalYear: before.fiscalYear,
          status: "PUBLISHED",
          id: { not: id },
        },
        data: { status: "ARCHIVED" },
      });
    }
    await tx.taxRule.update({ where: { id }, data: { status } });
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: `tax_rule.status.${status.toLowerCase()}`,
    entityType: "tax_rule",
    entityId: id,
    before: { status: before.status },
    after: { status },
    ip: await clientIp(),
  });
  revalidatePath("/admin/impostos");
  revalidatePath("/impostos/iptu");
  revalidatePath("/impostos/simulador");
}
