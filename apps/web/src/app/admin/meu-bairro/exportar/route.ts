import { REPORT_STATUS } from "@g360/shared";
import { clientIp } from "@/lib/admin-auth";
import { csvCell, listAdminReports, parseAdminReportFilters } from "@/lib/admin-reports";
import { recordAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/authz";

export const dynamic = "force-dynamic";

const MAX = 10_000;

/**
 * Exporta as ocorrências filtradas em CSV para a equipe. Sem dado pessoal: não sai nome, e-mail nem
 * telefone de quem registrou ou apoiou; a descrição também fica de fora (pode conter dado pessoal
 * que ainda não foi corrigido).
 */
export async function GET(req: Request) {
  const viewer = await requirePermission("moderation.review", "/admin/meu-bairro");
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const filters = parseAdminReportFilters(sp);
  const rows = await listAdminReports(filters, { skip: 0, take: MAX });
  const header = [
    "protocolo",
    "titulo",
    "situacao",
    "categoria",
    "bairro",
    "registrada_em",
    "encaminhada_para",
    "encaminhada_em",
    "primeira_resposta_em",
    "resolvida_em",
    "reaberturas",
    "apoios",
    "fotos",
  ];
  const iso = (d: Date | null) => (d ? d.toISOString() : "");
  const lines = rows.map((r) =>
    [
      r.protocol ?? r.id,
      r.title ?? "",
      REPORT_STATUS[r.status],
      r.categoryRef?.name ?? "",
      r.neighborhood?.name ?? "",
      iso(r.createdAt),
      r.forwardedTo ?? "",
      iso(r.forwardedAt),
      iso(r.firstResponseAt),
      iso(r.resolvedAt),
      r.reopenCount,
      r._count.supports,
      r._count.media,
    ]
      .map(csvCell)
      .join(","),
  );
  await recordAudit({
    actorId: viewer.user.id,
    action: "report.export",
    entityType: "report",
    entityId: null,
    after: { filters: { ...filters }, rows: rows.length },
    ip: await clientIp(),
  });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(`﻿${[header.join(","), ...lines].join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="meu-bairro-ocorrencias-${date}.csv"`,
      "cache-control": "no-store",
    },
  });
}
