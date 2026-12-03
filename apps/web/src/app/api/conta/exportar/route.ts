import { headers } from "next/headers";
import { prisma } from "@g360/database";
import { exportUserData } from "@g360/database/account";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Baixa tudo o que o Gravataí360 guarda sobre a pessoa logada (LGPD, art. 18, II e V). */
export async function GET() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    return Response.json({ error: "Entre na sua conta para baixar seus dados." }, { status: 401 });
  }
  const data = await exportUserData(prisma, session.user.id);
  if (!data) return Response.json({ error: "Conta não encontrada." }, { status: 404 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gravatai360-meus-dados-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
