import { representativeCard } from "@/lib/share-cards";
import { shareCardResponse } from "@/lib/share-card";

export const dynamic = "force-dynamic";

/** Imagem de prévia do perfil: /representantes/<slug>/imagem?formato=og|quadrado|retrato|story. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const card = await representativeCard(slug);
  if (!card) return new Response("Não encontrado", { status: 404 });
  return shareCardResponse(card, req, slug);
}
