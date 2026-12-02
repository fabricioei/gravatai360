import { NextResponse } from "next/server";
import { prisma } from "@g360/database";

export const dynamic = "force-dynamic";

/** Health check para o proxy reverso/monitoramento. Não expõe detalhes internos. */
export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "ok", latencyMs: Date.now() - started });
  } catch {
    return NextResponse.json({ status: "degraded", db: "unavailable" }, { status: 503 });
  }
}
