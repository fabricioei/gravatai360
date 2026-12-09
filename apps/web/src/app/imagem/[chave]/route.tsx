import { SECTION_CARDS, type SectionCardKey } from "@/lib/share-cards";
import { shareCardResponse } from "@/lib/share-card";

export const dynamic = "force-dynamic";

/** Imagem de prévia de link de uma seção do site: /imagem/<chave>?formato=og|quadrado|retrato|story. */
export async function GET(req: Request, ctx: { params: Promise<{ chave: string }> }) {
  const { chave } = await ctx.params;
  if (!Object.hasOwn(SECTION_CARDS, chave)) return new Response("Não encontrado", { status: 404 });
  const card = await SECTION_CARDS[chave as SectionCardKey].build();
  return shareCardResponse(card, req, chave);
}
