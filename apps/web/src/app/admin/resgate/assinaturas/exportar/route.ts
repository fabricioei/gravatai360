import { prisma } from "@g360/database";
import { RESCUE, publicCount } from "@g360/shared";
import { clientIp } from "@/lib/admin-auth";
import { csvCell } from "@/lib/admin-reports";
import { recordAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/authz";
import { signaturesByNeighborhood } from "@/lib/resgate";

export const dynamic = "force-dynamic";

/**
 * Relatório do abaixo-assinado para entregar à Câmara. Só assinaturas confirmadas; nome aparece apenas
 * para quem autorizou. Nunca sai e-mail (ele nem existe mais depois da confirmação).
 */
export async function GET() {
  const viewer = await requirePermission("content.publish", "/admin/resgate/assinaturas");
  const [rows, byHood] = await Promise.all([
    prisma.rescueSignature.findMany({
      where: { confirmedAt: { not: null } },
      orderBy: { confirmedAt: "asc" },
      select: { name: true, neighborhood: true, publishName: true, confirmedAt: true },
    }),
    signaturesByNeighborhood(),
  ]);
  const lines = [
    csvCell(RESCUE.petitionTitle),
    csvCell(RESCUE.petitionText),
    csvCell(RESCUE.petitionNotice),
    `${csvCell("Total de assinaturas confirmadas")},${rows.length}`,
    `${csvCell("Gerado em")},${csvCell(new Date().toISOString())}`,
    "",
    "bairro,assinaturas",
    ...byHood.map((b) => `${csvCell(b.name)},${publicCount(b.count) ?? "menos de 3"}`),
    "",
    "numero,nome,bairro,confirmada_em",
    ...rows.map((r, i) =>
      [
        i + 1,
        r.publishName ? r.name : "Nome não autorizado para divulgação",
        r.neighborhood,
        r.confirmedAt!.toISOString(),
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  await recordAudit({
    actorId: viewer.user.id,
    action: "rescue.signature.export",
    entityType: "rescue_signature",
    entityId: null,
    after: { rows: rows.length },
    ip: await clientIp(),
  });
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abaixo-assinado-resgate-voluntario-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
