import { rreoToCsv } from "@g360/shared";
import { getRreo } from "@/lib/budget";

export const dynamic = "force-dynamic";

/** Exporta as linhas oficiais do RREO em CSV, sem transformação. */
export async function GET(req: Request) {
  const p = /^(\d{4})-([1-6])$/.exec(new URL(req.url).searchParams.get("periodo") ?? "");
  if (!p) return new Response("Informe periodo=AAAA-B (bimestre de 1 a 6).", { status: 400 });
  const doc = await getRreo(Number(p[1]), Number(p[2]));
  if (!doc) return new Response("Relatório não encontrado.", { status: 404 });
  const name = `rreo-gravatai-${doc.exercicio}-${doc.periodo}bim.csv`;
  return new Response(`﻿${rreoToCsv(doc.rows)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "x-source-url": doc.url,
    },
  });
}
