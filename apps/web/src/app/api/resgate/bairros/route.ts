import { NextResponse } from "next/server";
import { campaignPublished, supportGeo } from "@/lib/resgate";

export const dynamic = "force-dynamic";

/** Contornos dos bairros com o total agregado de assinaturas confirmadas (nunca pontos ou endereços). */
export async function GET() {
  if (!(await campaignPublished()))
    return NextResponse.json({ erro: "Campanha fora do ar." }, { status: 404 });
  const data = await supportGeo();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" },
  });
}
