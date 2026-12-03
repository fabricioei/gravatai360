"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";

const schema = z.object({
  id: z.string().min(1).max(64),
  status: z.enum(["PUBLISHED", "AWAITING_REVIEW", "ARCHIVED"]),
  kind: z.enum(["procurement", "contract"]),
});

/**
 * Situação editorial de licitações e contratos. Os coletados de fonte oficial já aparecem quando passam nas
 * verificações automáticas (VALIDATED); aqui o editor confirma (PUBLISHED), tira do ar para revisar
 * (AWAITING_REVIEW) ou arquiva. Dado de demonstração nunca é publicado em produção.
 */
export async function setProcurementEditorial(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const { id, status, kind } = schema.parse(Object.fromEntries(fd));
  const select = { editorial: true, origin: true } as const;
  const before =
    kind === "procurement"
      ? await prisma.procurement.findUniqueOrThrow({ where: { id }, select })
      : await prisma.contract.findUniqueOrThrow({ where: { id }, select });
  if (status === "PUBLISHED" && before.origin === "DEMO" && process.env.NODE_ENV === "production")
    throw new Error("Dados de demonstração não podem ser publicados em produção.");
  if (kind === "procurement")
    await prisma.procurement.update({ where: { id }, data: { editorial: status } });
  else await prisma.contract.update({ where: { id }, data: { editorial: status } });
  await recordAudit({
    actorId: viewer.user.id,
    action: `${kind}.editorial.${status.toLowerCase()}`,
    entityType: kind,
    entityId: id,
    before: { editorial: before.editorial },
    after: { editorial: status },
    ip: await clientIp(),
  });
  revalidatePath("/admin/licitacoes");
  revalidatePath(kind === "procurement" ? "/licitacoes" : "/contratos");
  revalidatePath(kind === "procurement" ? `/licitacoes/${id}` : `/contratos/${id}`);
  revalidatePath("/noticias");
}

const priceSchema = z.object({
  id: z.string().min(1).max(64),
  review: z.enum(["DISMISSED", "RESTORED"]),
  note: z.string().trim().max(300).optional(),
});

/**
 * Revisão humana do alerta de preço de um item: ocultar quando a comparação não é justa (especificação
 * diferente apesar da mesma descrição, por exemplo) ou restaurar. A nota aparece no site e fica na auditoria.
 */
export async function setPriceReview(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const { id, review, note } = priceSchema.parse(Object.fromEntries(fd));
  if (review === "DISMISSED" && !note)
    throw new Error("Explique por que a comparação não vale para este item.");
  const before = await prisma.procurementItem.findUniqueOrThrow({
    where: { id },
    select: { procurementId: true, priceReview: true, priceReviewNote: true },
  });
  const data =
    review === "DISMISSED"
      ? { priceReview: "DISMISSED", priceReviewNote: note!, priceReviewedAt: new Date() }
      : { priceReview: null, priceReviewNote: null, priceReviewedAt: new Date() };
  await prisma.procurementItem.update({ where: { id }, data });
  await recordAudit({
    actorId: viewer.user.id,
    action: `procurement.item.price.${review.toLowerCase()}`,
    entityType: "procurement_item",
    entityId: id,
    before: { priceReview: before.priceReview, note: before.priceReviewNote },
    after: { priceReview: data.priceReview, note: data.priceReviewNote },
    ip: await clientIp(),
  });
  revalidatePath("/admin/licitacoes");
  revalidatePath("/licitacoes");
  revalidatePath("/licitacoes/precos");
  revalidatePath(`/licitacoes/${before.procurementId}`);
}
