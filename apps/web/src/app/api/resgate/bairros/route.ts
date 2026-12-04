import { NextResponse } from "next/server";
import { supportGeo } from "@/lib/resgate";

export const dynamic = "force-dynamic";

/** Contornos dos bairros com o total agregado de assinaturas confirmadas (nunca pontos ou endereços). */
export async function GET() {
  const data = await supportGeo();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" },
  });
}
