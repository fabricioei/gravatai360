import { sessionDayCard } from "@/lib/share-cards";
import { shareCardResponse } from "@/lib/share-card";

export const dynamic = "force-dynamic";

/** Imagem de prévia de um dia de sessão: /camara/sessoes/<AAAA-MM-DD>/imagem?formato=og|quadrado|retrato|story. */
export async function GET(req: Request, ctx: { params: Promise<{ data: string }> }) {
  const { data } = await ctx.params;
  const card = await sessionDayCard(data);
  if (!card) return new Response("Não encontrado", { status: 404 });
  return shareCardResponse(card, req, `sessao-${data}`);
}
