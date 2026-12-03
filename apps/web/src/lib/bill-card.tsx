import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import {
  BILL_FAMILY,
  BILL_STAGE,
  VOTE_ORDER,
  billFamily,
  formatDate,
  tallyVotes,
  type VoteChoice,
} from "@g360/shared";
import { projectTitle } from "@/components/legislative";
import { getProject } from "@/lib/legislative";
import { SITE } from "@/lib/site";

/** Formatos das imagens de compartilhamento (pixels). */
export const CARD_FORMATS = {
  quadrado: { width: 1080, height: 1080, label: "Quadrado (1080 × 1080)" },
  retrato: { width: 1080, height: 1350, label: "Retrato (1080 × 1350)" },
  story: { width: 1080, height: 1920, label: "Story (1080 × 1920)" },
  og: { width: 1200, height: 630, label: "Prévia de link (1200 × 630)" },
} as const;
export type CardFormat = keyof typeof CARD_FORMATS;

const C = {
  bg: "#0b192c",
  fg: "#f8fafc",
  muted: "#a3b2c6",
  line: "#1e3550",
  accent: "#24c6c8",
  yes: "#22a35a",
  no: "#e5484d",
  abst: "#d4a106",
  absent: "#6b7a90",
  na: "#3a4a60",
};
const VOTE_HEX: Record<VoteChoice, string> = {
  YES: C.yes,
  NO: C.no,
  ABSTENTION: C.abst,
  ABSENT: C.absent,
  IMPEDED: C.absent,
  UNAVAILABLE: C.na,
};
const PLURAL: Record<VoteChoice, string> = {
  YES: "Favoráveis",
  NO: "Contrários",
  ABSTENTION: "Abstenções",
  ABSENT: "Ausentes",
  IMPEDED: "Impedidos",
  UNAVAILABLE: "Sem informação",
};

async function font(file: string) {
  for (const base of [process.cwd(), join(process.cwd(), "apps/web")]) {
    try {
      return await readFile(join(base, "public/fonts", file));
    } catch {
      // tenta o próximo caminho (dev e imagem standalone)
    }
  }
  return null;
}

function clip(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

/**
 * Imagem de compartilhamento de uma matéria: nome, situação, placar oficial da votação mais
 * recente, data, fonte e marca. Só dados publicados; sem placar quando não há votação nominal.
 */
export async function billCardImage(id: string, format: CardFormat) {
  const p = await getProject(id);
  if (!p) return null;
  const { width, height } = CARD_FORMATS[format];
  const wide = format === "og";
  const tall = format === "story";
  const family = billFamily(p.kind);

  const groups = new Map<string, typeof p.votes>();
  for (const v of p.votes) {
    const key = `${v.votedAt.toISOString()}|${v.roundLabel}`;
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  const latest = [...groups.values()].sort(
    (a, b) => b[0]!.votedAt.getTime() - a[0]!.votedAt.getTime(),
  )[0];
  const tally = latest ? tallyVotes(latest.map((v) => v.choice)) : null;
  const shown = tally ? VOTE_ORDER.filter((k) => tally.counts[k] > 0) : [];
  const host = SITE.url.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const source = (() => {
    try {
      return new URL(p.sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      return "fonte oficial";
    }
  })();

  const pad = wide ? 64 : 88;
  const titleSize = wide ? 60 : tall ? 96 : 84;
  const bodySize = wide ? 26 : tall ? 38 : 34;
  const figure = wide ? 64 : tall ? 120 : 100;

  const [regular, semibold] = await Promise.all([
    font("Geist-Regular.ttf"),
    font("Geist-SemiBold.ttf"),
  ]);
  const fonts = [
    ...(regular
      ? [{ name: "Geist", data: regular, weight: 400 as const, style: "normal" as const }]
      : []),
    ...(semibold
      ? [{ name: "Geist", data: semibold, weight: 600 as const, style: "normal" as const }]
      : []),
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: C.bg,
          color: C.fg,
          padding: pad,
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: wide ? 16 : 28 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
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
              <span style={{ color: C.muted }}>
                {family ? BILL_FAMILY[family].label : "Câmara de Vereadores"} · Câmara de Gravataí
              </span>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: wide ? 22 : 28,
                fontWeight: 600,
                padding: wide ? "8px 18px" : "10px 22px",
                borderRadius: 999,
                border: `2px solid ${C.line}`,
              }}
            >
              {BILL_STAGE[p.stage]}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: titleSize,
              fontWeight: 600,
              lineHeight: 1.05,
              letterSpacing: -2,
            }}
          >
            {projectTitle(p)}
          </div>
          <div style={{ display: "flex", fontSize: bodySize, lineHeight: 1.35, color: C.muted }}>
            {clip(p.summary, wide ? 150 : tall ? 260 : 200)}
          </div>
        </div>

        {tally && latest ? (
          <div style={{ display: "flex", flexDirection: "column", gap: wide ? 14 : 28 }}>
            <div style={{ display: "flex", fontSize: wide ? 22 : 28, color: C.muted }}>
              {`Placar oficial · ${formatDate(latest[0]!.votedAt)}${latest[0]!.result ? ` · ${latest[0]!.result}` : ""}`}
            </div>
            <div style={{ display: "flex", gap: wide ? 40 : 56, flexWrap: "wrap" }}>
              {shown.map((k) => (
                <div key={k} style={{ display: "flex", flexDirection: "column" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      fontSize: wide ? 22 : 28,
                      color: C.muted,
                    }}
                  >
                    <div
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 999,
                        background: VOTE_HEX[k],
                        display: "flex",
                      }}
                    />
                    {PLURAL[k]}
                  </div>
                  <div
                    style={{ display: "flex", fontSize: figure, fontWeight: 600, lineHeight: 1.1 }}
                  >
                    {String(tally.counts[k])}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                width: "100%",
                height: wide ? 16 : 24,
                borderRadius: 999,
                overflow: "hidden",
                gap: 4,
              }}
            >
              {shown.map((k) => (
                <div
                  key={k}
                  style={{
                    display: "flex",
                    height: "100%",
                    width: `${(tally.counts[k] / tally.total) * 100}%`,
                    background: VOTE_HEX[k],
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: bodySize, color: C.muted }}>
            Ainda não há votação nominal publicada.
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderTop: `2px solid ${C.line}`,
            paddingTop: wide ? 18 : 32,
            fontSize: wide ? 20 : 26,
            color: C.muted,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span>{`Fonte: ${source}`}</span>
            <span>{`Atualizado em ${formatDate(p.updatedAt)}`}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
            <div
              style={{ display: "flex", fontSize: wide ? 32 : 44, fontWeight: 600, color: C.fg }}
            >
              <span>Gravataí</span>
              <span style={{ color: C.accent }}>360</span>
            </div>
            <span>{host}</span>
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: fonts.length ? fonts : undefined,
      headers: { "cache-control": "public, max-age=600, s-maxage=600" },
    },
  );
}
