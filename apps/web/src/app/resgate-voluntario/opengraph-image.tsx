import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { RESCUE } from "@g360/shared";

export const alt = RESCUE.ogTitle;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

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

/** Imagem de prévia do link da campanha (WhatsApp, redes sociais). */
export default async function Image() {
  const [regular, semibold] = await Promise.all([
    font("Geist-Regular.ttf"),
    font("Geist-SemiBold.ttf"),
  ]);
  const fonts = [
    ...(regular ? [{ name: "Geist", data: regular, weight: 400 as const }] : []),
    ...(semibold ? [{ name: "Geist", data: semibold, weight: 600 as const }] : []),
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
          background: "#0a2a66",
          color: "#fff",
          fontFamily: "Geist",
          borderTop: "16px solid #c8102e",
          padding: "56px 72px",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, opacity: 0.85 }}>
          Gravataí pela Vida · Resgate Voluntário
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            fontSize: 70,
            fontWeight: 600,
            lineHeight: 1.02,
            letterSpacing: "-0.04em",
            textTransform: "uppercase",
          }}
        >
          Governos passam. A necessidade de salvar vidas permanece.
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 26,
          }}
        >
          <span
            style={{
              background: "#c8102e",
              borderRadius: 999,
              padding: "10px 26px",
              fontWeight: 600,
            }}
          >
            Eu apoio o resgate voluntário
          </span>
          <span style={{ opacity: 0.8 }}>gravatai360.com.br/resgate-voluntario</span>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
