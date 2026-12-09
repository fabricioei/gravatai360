import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatDate } from "@g360/shared";
import { SITE } from "@/lib/site";

/**
 * Imagens de prévia de link (WhatsApp, Facebook, Instagram): o mesmo desenho do cartão do projeto de lei,
 * com dados reais e a fonte. Nunca recebe texto de quem acessa: tudo vem do código ou do banco.
 */
export const SHARE_FORMATS = {
  og: { width: 1200, height: 630 },
  quadrado: { width: 1080, height: 1080 },
  retrato: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
} as const;
export type ShareFormat = keyof typeof SHARE_FORMATS;

export function shareFormat(asked: string | null): ShareFormat {
  return asked && Object.hasOwn(SHARE_FORMATS, asked) ? (asked as ShareFormat) : "og";
}

/** Resposta da rota de imagem: ?formato=og|quadrado|retrato|story e ?baixar=1 para salvar o arquivo. */
export async function shareCardResponse(card: ShareCard, req: Request, name: string) {
  const url = new URL(req.url);
  const format = shareFormat(url.searchParams.get("formato"));
  const img = await shareCardImage(card, format);
  if (url.searchParams.get("baixar") === "1") {
    const { width, height } = SHARE_FORMATS[format];
    img.headers.set(
      "content-disposition",
      `attachment; filename="gravatai360-${name.replace(/[^a-z0-9-]/gi, "")}-${width}x${height}.png"`,
    );
  }
  return img;
}

const C = {
  bg: "#0b192c",
  fg: "#f8fafc",
  muted: "#a3b2c6",
  line: "#1e3550",
  accent: "#24c6c8",
  warn: "#f2b84b",
};

export interface ShareFigure {
  label: string;
  value: string;
}

export interface ShareCard {
  /** Linha de cima: assunto e órgão ("Câmara de Gravataí · Vereadora"). */
  kicker: string;
  title: string;
  subtitle?: string | null;
  /** Até 3 números grandes, cada um com o rótulo em cima. */
  figures?: ShareFigure[];
  /** Ressalva curta abaixo dos números (ex.: "acima da mediana não é prova de irregularidade"). */
  note?: string | null;
  /** Nome curto da fonte oficial. */
  source: string;
  updatedAt?: Date | null;
  /** Foto de fundo (JPEG em public/), com o crédito obrigatório da licença. */
  photo?: { file: string; credit: string } | null;
}

async function asset(path: string) {
  for (const base of [process.cwd(), join(process.cwd(), "apps/web")]) {
    try {
      return await readFile(join(base, "public", path));
    } catch {
      // tenta o próximo caminho (dev e imagem standalone)
    }
  }
  return null;
}

export function clip(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export async function shareCardImage(card: ShareCard, format: ShareFormat = "og") {
  const { width, height } = SHARE_FORMATS[format];
  const wide = format === "og";
  const tall = format === "story";
  const [regular, semibold, photo] = await Promise.all([
    asset("fonts/Geist-Regular.ttf"),
    asset("fonts/Geist-SemiBold.ttf"),
    card.photo ? asset(card.photo.file) : Promise.resolve(null),
  ]);
  const fonts = [
    ...(regular
      ? [{ name: "Geist", data: regular, weight: 400 as const, style: "normal" as const }]
      : []),
    ...(semibold
      ? [{ name: "Geist", data: semibold, weight: 600 as const, style: "normal" as const }]
      : []),
  ];
  const host = SITE.url.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const pad = wide ? 64 : 88;
  const figures = (card.figures ?? []).slice(0, 3);
  const longTitle = card.title.length > (wide ? 48 : 60);
  const titleSize = wide ? (longTitle ? 54 : 66) : tall ? 100 : longTitle ? 76 : 88;
  const bodySize = wide ? 26 : tall ? 40 : 34;
  const figureSize = wide ? (figures.length > 2 ? 58 : 68) : tall ? 112 : 92;
  const small = wide ? 21 : 27;
  const bg = photo ? `data:image/jpeg;base64,${photo.toString("base64")}` : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: C.bg,
          color: C.fg,
          fontFamily: "Geist",
        }}
      >
        {bg && (
          // eslint-disable-next-line @next/next/no-img-element -- ImageResponse (satori) só aceita <img>
          <img
            src={bg}
            alt=""
            width={width}
            height={height}
            style={{ position: "absolute", top: 0, left: 0, width, height, objectFit: "cover" }}
          />
        )}
        {bg && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width,
              height,
              display: "flex",
              background:
                "linear-gradient(to right, rgba(5,12,22,0.92) 0%, rgba(5,12,22,0.78) 45%, rgba(5,12,22,0.2) 100%)",
            }}
          />
        )}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            padding: pad,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: wide ? 16 : 28 }}>
            <div
              style={{ display: "flex", alignItems: "center", gap: 14, fontSize: wide ? 24 : 30 }}
            >
              <div
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  background: C.accent,
                  display: "flex",
                }}
              />
              <span style={{ color: bg ? "#d7e0ea" : C.muted }}>{card.kicker}</span>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: titleSize,
                fontWeight: 600,
                lineHeight: 1.04,
                letterSpacing: -2,
              }}
            >
              {clip(card.title, wide ? 90 : 120)}
            </div>
            {card.subtitle && (
              <div
                style={{
                  display: "flex",
                  fontSize: bodySize,
                  lineHeight: 1.35,
                  color: bg ? "#d7e0ea" : C.muted,
                }}
              >
                {clip(card.subtitle, wide ? 140 : tall ? 260 : 190)}
              </div>
            )}
          </div>

          {figures.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: wide ? 10 : 24 }}>
              <div
                style={{
                  display: "flex",
                  gap: wide ? 48 : 40,
                  flexDirection: tall ? "column" : "row",
                  flexWrap: "wrap",
                }}
              >
                {figures.map((f) => (
                  <div key={f.label} style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", fontSize: small + 1, color: C.muted }}>
                      {f.label}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        fontSize: figureSize,
                        fontWeight: 600,
                        lineHeight: 1.08,
                        letterSpacing: -2,
                      }}
                    >
                      {f.value}
                    </div>
                  </div>
                ))}
              </div>
              {card.note && (
                <div style={{ display: "flex", fontSize: small, color: C.warn, lineHeight: 1.3 }}>
                  {clip(card.note, wide ? 110 : 180)}
                </div>
              )}
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              borderTop: `2px solid ${bg ? "rgba(255,255,255,0.25)" : C.line}`,
              paddingTop: wide ? 18 : 32,
              fontSize: small - 1,
              color: bg ? "#d7e0ea" : C.muted,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span>{`Fonte: ${card.source}`}</span>
              {card.updatedAt && <span>{`Atualizado em ${formatDate(card.updatedAt)}`}</span>}
              {card.photo && <span>{card.photo.credit}</span>}
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}
            >
              <div
                style={{ display: "flex", fontSize: wide ? 34 : 46, fontWeight: 600, color: C.fg }}
              >
                <span>Gravataí</span>
                <span style={{ color: C.accent }}>360</span>
              </div>
              <span>{host}</span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: fonts.length ? fonts : undefined,
      headers: { "cache-control": "public, max-age=900, s-maxage=900" },
    },
  );
}
