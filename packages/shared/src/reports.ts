/**
 * Problemas urbanos registrados por moradores (Meu bairro).
 *
 * Privacidade: a foto é regravada no servidor sem metadados (EXIF/GPS) e a localização é
 * arredondada para cerca de 100 m antes de ser salva. Nada aparece sem moderação humana.
 */
import { z } from "zod";

export const REPORT_CATEGORIES = [
  "POTHOLE",
  "LIGHTING",
  "FLOODING",
  "WASTE",
  "SIGNAGE",
  "ACCESSIBILITY",
  "OTHER",
] as const;
export type ReportCategoryKey = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUS = {
  UNDER_MODERATION: "Em moderação",
  REGISTERED: "Registrado no Gravataí360",
  FORWARDED: "Encaminhado ao órgão responsável",
  ACKNOWLEDGED: "Recebido pelo órgão",
  RESOLVED: "Resolvido",
  DUPLICATE: "Duplicado",
  REJECTED: "Não aprovado na moderação",
} as const;
export type ReportStatusKey = keyof typeof REPORT_STATUS;

/** Situações visíveis ao público. */
export const PUBLIC_REPORT_STATUSES = [
  "REGISTERED",
  "FORWARDED",
  "ACKNOWLEDGED",
  "RESOLVED",
] as const;
/** Situações em que um registro ainda está "aberto" para checagem de duplicidade e apoios. */
export const OPEN_REPORT_STATUSES = [
  "UNDER_MODERATION",
  "REGISTERED",
  "FORWARDED",
  "ACKNOWLEDGED",
] as const;

/**
 * Caixa ampla em torno de Gravataí/RS, só para barrar coordenadas claramente fora da cidade.
 * Não é o limite oficial do município (que ainda não foi carregado de fonte oficial).
 */
export const CITY_BOX = { minLat: -30.15, maxLat: -29.65, minLng: -51.2, maxLng: -50.6 } as const;

/** Distância (m) e janela (dias) da checagem de duplicidade. */
export const DUPLICATE_RADIUS_M = 150;
export const DUPLICATE_WINDOW_DAYS = 90;

/** Casas decimais mantidas: 3 ≈ 110 m na latitude de Gravataí. */
export const COORD_DECIMALS = 3;

export function roundCoord(v: number, decimals = COORD_DECIMALS) {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

const coord = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : Number(v)))
  .pipe(z.number().finite().optional())
  .optional();

export const reportSchema = z
  .object({
    category: z.enum(REPORT_CATEGORIES, { message: "Escolha o tipo de problema." }),
    description: z
      .string()
      .trim()
      .min(20, "Descrição: escreva ao menos 20 caracteres.")
      .max(1500, "Descrição: use no máximo 1500 caracteres."),
    locationHint: z
      .string()
      .trim()
      .min(5, "Ponto de referência: escreva ao menos 5 caracteres.")
      .max(160, "Ponto de referência: use no máximo 160 caracteres."),
    lat: coord,
    lng: coord,
    confirmNew: z.literal("1").optional(),
  })
  .superRefine((r, ctx) => {
    if ((r.lat === undefined) !== (r.lng === undefined)) {
      ctx.addIssue({ code: "custom", path: ["lat"], message: "Localização incompleta." });
      return;
    }
    if (r.lat !== undefined && r.lng !== undefined) {
      const inside =
        r.lat >= CITY_BOX.minLat &&
        r.lat <= CITY_BOX.maxLat &&
        r.lng >= CITY_BOX.minLng &&
        r.lng <= CITY_BOX.maxLng;
      if (!inside)
        ctx.addIssue({
          code: "custom",
          path: ["lat"],
          message: "A localização parece estar fora de Gravataí. Confira ou envie sem localização.",
        });
    }
  })
  .transform((r) => ({
    ...r,
    lat: r.lat === undefined ? undefined : roundCoord(r.lat),
    lng: r.lng === undefined ? undefined : roundCoord(r.lng),
  }));
export type ReportInput = z.infer<typeof reportSchema>;

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(3, "Comentário: escreva ao menos 3 caracteres.")
    .max(1000, "Comentário: use no máximo 1000 caracteres."),
});

/** Fotos: tipos aceitos e limites (o servidor regrava tudo em WebP sem metadados). */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
export const PHOTO_MAX_SIDE = 1600;

/** Distância aproximada em metros (haversine), para mostrar "a 80 m". */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
