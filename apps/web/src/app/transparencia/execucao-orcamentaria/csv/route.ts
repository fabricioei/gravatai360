import { rreoToCsv } from "@g360/shared";
import { RREO_ANEXO_FUNCOES, RREO_ANEXO_RECEITAS, getRreo } from "@/lib/budget";

export const dynamic = "force-dynamic";

/** Exporta as linhas oficiais do RREO em CSV, sem transformação. */
export async function GET(req: Request) {
  const qs = new URL(req.url).searchParams;
  const p = /^(\d{4})-([1-6])$/.exec(qs.get("periodo") ?? "");
  if (!p) return new Response("Informe periodo=AAAA-B (bimestre de 1 a 6).", { status: 400 });
  const anexoCode = qs.get("anexo") ?? "01";
  if (anexoCode !== "01" && anexoCode !== "02") {
    return new Response("Informe anexo=01 ou anexo=02.", { status: 400 });
  }
  const anexo = anexoCode === "02" ? RREO_ANEXO_FUNCOES : RREO_ANEXO_RECEITAS;
  const doc = await getRreo(Number(p[1]), Number(p[2]), anexo);
  if (!doc) return new Response("Relatório não encontrado.", { status: 404 });
  const name = `rreo-gravatai-${doc.exercicio}-${doc.periodo}bim-anexo${anexoCode}.csv`;
  return new Response(`﻿${rreoToCsv(doc.rows)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "x-source-url": doc.url,
    },
  });
}
