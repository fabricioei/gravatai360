import { CARD_FORMATS, billCardImage, type CardFormat } from "@/lib/bill-card";

export const dynamic = "force-dynamic";

/** Imagem para compartilhar: ?formato=quadrado|retrato|story|og (padrão: quadrado). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const asked = url.searchParams.get("formato") ?? "quadrado";
  const format = (asked in CARD_FORMATS ? asked : "quadrado") as CardFormat;
  const img = await billCardImage(id, format);
  if (!img) return new Response("Não encontrado", { status: 404 });
  if (url.searchParams.get("baixar") === "1")
    img.headers.set(
      "content-disposition",
      `attachment; filename="gravatai360-${id}-${CARD_FORMATS[format].width}x${CARD_FORMATS[format].height}.png"`,
    );
  return img;
}
