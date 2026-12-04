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
  REGISTERED: "Aguardando encaminhamento",
  FORWARDED: "Encaminhada",
  ACKNOWLEDGED: "Recebida pelo órgão",
  IN_PROGRESS: "Serviço em execução",
  SOLUTION_REPORTED: "Solução informada",
  RESOLVED: "Solução confirmada",
  REOPENED: "Reaberta",
  DUPLICATE: "Duplicada",
  REJECTED: "Não aprovada na moderação",
} as const;
export type ReportStatusKey = keyof typeof REPORT_STATUS;

/** Explicação curta de cada situação, em linguagem simples (aparece ao lado do selo). */
export const REPORT_STATUS_HELP: Record<ReportStatusKey, string> = {
  UNDER_MODERATION:
    "A equipe confere se não há dados pessoais, rostos ou placas antes de publicar.",
  REGISTERED: "Publicada no Gravataí360. Ainda não foi encaminhada a um órgão.",
  FORWARDED: "Enviada ao órgão ou representante. Envio não quer dizer que já foi lida.",
  ACKNOWLEDGED: "O órgão confirmou que recebeu.",
  IN_PROGRESS: "Uma fonte identificada informou que o serviço está sendo feito.",
  SOLUTION_REPORTED: "Alguém informou que resolveu. Falta confirmar no local.",
  RESOLVED: "A solução foi confirmada pelo morador ou pela equipe, com foto ou visita.",
  REOPENED: "O problema voltou ou não foi resolvido de verdade.",
  DUPLICATE: "Já havia uma ocorrência igual. Os apoios contam na original.",
  REJECTED: "Não atendeu às regras de publicação.",
};

/** Tom visual do selo de cada situação (neutro em relação a qualquer órgão ou partido). */
export const REPORT_STATUS_TONE: Record<
  ReportStatusKey,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  UNDER_MODERATION: "neutral",
  REGISTERED: "warning",
  FORWARDED: "info",
  ACKNOWLEDGED: "info",
  IN_PROGRESS: "info",
  SOLUTION_REPORTED: "info",
  RESOLVED: "success",
  REOPENED: "danger",
  DUPLICATE: "neutral",
  REJECTED: "danger",
};

/** Situações visíveis ao público. */
export const PUBLIC_REPORT_STATUSES = [
  "REGISTERED",
  "FORWARDED",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "RESOLVED",
  "REOPENED",
] as const;
/** Situações em que um registro ainda está "aberto" para checagem de duplicidade e apoios. */
export const OPEN_REPORT_STATUSES = [
  "UNDER_MODERATION",
  "REGISTERED",
  "FORWARDED",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "REOPENED",
] as const;
/** Abertas e públicas: aceitam apoios ("Esse problema também me afeta"). */
export const SUPPORTABLE_REPORT_STATUSES = [
  "REGISTERED",
  "FORWARDED",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "REOPENED",
] as const;

/** Filtro de situação do painel público (agrupa as etapas como o cidadão entende). */
export const REPORT_STATUS_FILTER = {
  aguardando: { label: "Aguardando resposta", statuses: ["REGISTERED", "FORWARDED", "REOPENED"] },
  encaminhadas: { label: "Encaminhadas", statuses: ["FORWARDED"] },
  andamento: {
    label: "Em andamento",
    statuses: ["ACKNOWLEDGED", "IN_PROGRESS", "SOLUTION_REPORTED"],
  },
  resolvidas: { label: "Resolvidas", statuses: ["RESOLVED"] },
} as const satisfies Record<string, { label: string; statuses: readonly ReportStatusKey[] }>;
export type ReportStatusFilterKey = keyof typeof REPORT_STATUS_FILTER;

/** Períodos do painel público. */
export const REPORT_PERIODS = {
  "7d": { label: "Últimos 7 dias", days: 7 },
  "30d": { label: "Últimos 30 dias", days: 30 },
  "90d": { label: "Últimos 90 dias", days: 90 },
  "12m": { label: "Últimos 12 meses", days: 365 },
} as const;
export type ReportPeriodKey = keyof typeof REPORT_PERIODS;

/** Etapas da linha do tempo. */
export const REPORT_EVENT = {
  CREATED: "Ocorrência registrada",
  VALIDATED: "Ocorrência validada",
  FORWARDED: "Encaminhamento realizado",
  DELIVERY_CONFIRMED: "Entrega confirmada",
  AGENCY_ACKNOWLEDGED: "Órgão confirmou o recebimento",
  REPRESENTATIVE_RESPONDED: "Vereador respondeu",
  MEASURE_REQUESTED: "Providências solicitadas",
  IN_PROGRESS: "Serviço em execução",
  SOLUTION_REPORTED: "Solução informada",
  SOLUTION_CONFIRMED: "Solução confirmada",
  REOPENED: "Ocorrência reaberta",
  DUPLICATE: "Marcada como duplicada",
  NOTE: "Atualização",
} as const;
export type ReportEventKey = keyof typeof REPORT_EVENT;

/** Eventos que contam como "resposta" para o tempo médio de resposta. */
export const REPORT_RESPONSE_EVENTS = [
  "AGENCY_ACKNOWLEDGED",
  "REPRESENTATIVE_RESPONDED",
] as const satisfies readonly ReportEventKey[];

/** Etapas mostradas como trilha (mesmo as que ainda não aconteceram), na ordem. */
export const REPORT_TRACK: readonly ReportEventKey[] = [
  "CREATED",
  "VALIDATED",
  "FORWARDED",
  "REPRESENTATIVE_RESPONDED",
  "MEASURE_REQUESTED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "SOLUTION_CONFIRMED",
];

/** Protocolo público: G360-AAAA-NNNNNN. */
export const PROTOCOL_RE = /^G360-(\d{4})-(\d{6})$/;
export function formatProtocol(year: number, n: number) {
  return `G360-${year}-${String(n).padStart(6, "0")}`;
}
export function isProtocol(v: string) {
  return PROTOCOL_RE.test(v);
}

/** Ícones Lucide permitidos para categorias (o painel só aceita estes nomes). */
export const REPORT_ICONS = [
  "CircleDot",
  "Route",
  "Lightbulb",
  "Droplets",
  "Waves",
  "Trash2",
  "Accessibility",
  "Bus",
  "Signpost",
  "Trees",
  "Leaf",
  "HeartPulse",
  "Construction",
  "CircleHelp",
  "TriangleAlert",
  "Dog",
  "TrafficCone",
  "Building2",
  "School",
  "Volume2",
] as const;
export type ReportIconName = (typeof REPORT_ICONS)[number];

/** Até 5 fotos por ocorrência. */
export const REPORT_MAX_PHOTOS = 5;

const HEX = /^#[0-9a-fA-F]{6}$/;
export const reportCategoryConfigSchema = z.object({
  name: z.string().trim().min(3, "Nome muito curto.").max(60),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minúsculas, números e hífens.")
    .max(60),
  icon: z.enum(REPORT_ICONS, { message: "Escolha um ícone da lista." }),
  color: z.string().regex(HEX, "Cor no formato #RRGGBB."),
  sector: z.string().trim().max(160).optional(),
  agencyId: z.string().trim().max(64).optional(),
  active: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
});

const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url("Use um endereço completo (https://…).")
  .refine((v) => v.startsWith("https://") || v.startsWith("http://"), "Use um endereço http(s).");

/** Órgão responsável: só com fonte oficial e data em que os dados foram conferidos. */
export const publicAgencySchema = z.object({
  name: z.string().trim().min(3, "Nome muito curto.").max(160),
  acronym: z.string().trim().max(20).optional(),
  channels: z.string().trim().max(500).optional(),
  url: httpsUrl.optional(),
  sourceUrl: httpsUrl,
  checkedAt: z.coerce.date({ message: "Informe a data da conferência." }),
  active: z.boolean(),
});

/** Título automático quando o morador não escreve um: "Categoria: local". */
export function autoReportTitle(category: string, locationHint: string) {
  const t = `${category}: ${locationHint}`.replace(/\s+/g, " ").trim();
  return t.length > 90 ? `${t.slice(0, 89).trimEnd()}…` : t;
}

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
    category: z
      .string({ message: "Escolha a categoria." })
      .trim()
      .regex(/^[a-z0-9-]{2,60}$/, "Escolha a categoria."),
    /** Opcional: sem título, o servidor monta um com a categoria e o local. */
    title: z
      .string()
      .trim()
      .max(90, "Título: use no máximo 90 caracteres.")
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => v === undefined || v.length >= 5, "Título: escreva ao menos 5 caracteres."),
    description: z
      .string()
      .trim()
      .min(10, "Conte o problema em poucas palavras (ao menos 10 letras).")
      .max(1500, "Descrição: use no máximo 1500 caracteres."),
    locationHint: z
      .string()
      .trim()
      .min(5, "Ponto de referência: escreva ao menos 5 caracteres.")
      .max(160, "Ponto de referência: use no máximo 160 caracteres."),
    neighborhoodId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .transform((v) => (v ? v : undefined)),
    anonymous: z.literal("1").optional(),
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
