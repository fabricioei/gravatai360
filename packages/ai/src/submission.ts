import { z } from "zod";
import { extractFigures, numberKey } from "./verifier";

/**
 * Contrato `g360.openbot/v1`: o OpenBot (agente próprio do projeto) pesquisa o que acontece em Gravataí e
 * envia ao portal notas ("Acontece em Gravataí") e sugestões de atualização de registros (projetos, sessões,
 * leis, licitações). Nada vai ao ar sem revisão humana no painel.
 *
 * Este arquivo traz o formato e o verificador determinístico (sem IA), que recusa na entrada:
 *  - item sem fonte https válida, ou de site bloqueado;
 *  - fonte marcada como oficial que não é de domínio público oficial (.gov.br, .leg.br, .jus.br...);
 *  - valor em R$, porcentagem ou número com 4+ dígitos que não aparece nos trechos da fonte;
 *  - resumo ou título que copia 10+ palavras seguidas da fonte (o texto precisa ser próprio);
 *  - data no futuro, ou nota sobre fato com mais de um ano.
 */
export const OPENBOT_FORMAT = "g360.openbot/v1";
export const OPENBOT_MAX_ITEMS = 20;

export const SUBMISSION_TOPICS = {
  camara: "Câmara",
  prefeitura: "Prefeitura",
  leis: "Leis e decretos",
  licitacoes: "Licitações e contratos",
  obras: "Obras",
  cidade: "Cidade",
} as const;
export type SubmissionTopic = keyof typeof SUBMISSION_TOPICS;

/** Sites que o portal decidiu não usar como fonte (ex.: rótulos partidários, sem licença). */
export const DEFAULT_BLOCKED_HOSTS = ["sobvigia.com.br"];

const OFFICIAL_SUFFIXES = [".gov.br", ".leg.br", ".jus.br", ".mp.br", ".def.br"];

// Sem caracteres de controle (exceto quebra de linha) e sem espaços nas pontas.
const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine(
      (s) => ![...s].some((c) => c !== "\n" && (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)),
      "Caracteres inválidos.",
    );

export const submissionItemSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[\w.:/-]+$/, "Use só letras, números e . : / - _"),
  tipo: z.enum(["nota", "sugestao"]),
  assunto: z.enum(Object.keys(SUBMISSION_TOPICS) as [SubmissionTopic, ...SubmissionTopic[]]),
  titulo: text(10, 140),
  resumo: text(40, 1200),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use AAAA-MM-DD."),
  fonte: z.object({
    url: z.string().trim().max(600),
    nome: text(2, 120),
    tipo: z.enum(["oficial", "imprensa"]),
  }),
  trechos: z.array(text(10, 600)).min(1).max(3),
  referencia: z
    .object({
      tipo: z.enum(["projeto", "sessao", "lei", "decreto", "licitacao", "contrato", "outro"]),
      numero: text(1, 40).optional(),
      ano: z.number().int().min(1950).max(2100).optional(),
    })
    .optional(),
  sugestao: text(10, 800).optional(),
});
export type SubmissionItem = z.infer<typeof submissionItemSchema>;

export const submissionBatchSchema = z.object({
  formato: z.literal(OPENBOT_FORMAT),
  agente: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,39}$/, "Use letras minúsculas, números e hífen (2 a 40)."),
  // Os itens são validados um a um, para um item ruim não derrubar o lote.
  itens: z.array(z.unknown()).min(1).max(OPENBOT_MAX_ITEMS),
});

export function isOfficialHost(host: string) {
  const h = host.toLowerCase();
  return OFFICIAL_SUFFIXES.some((s) => h.endsWith(s));
}

function hostBlocked(host: string, blocked: string[]) {
  const h = host.toLowerCase();
  return blocked.some((b) => h === b || h.endsWith(`.${b}`));
}

const words = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? [];

/** Primeira sequência de `size` palavras do texto que aparece igual na fonte (ou null). */
export function copiedRun(own: string, sources: string[], size = 10): string | null {
  const src = ` ${sources.map((s) => words(s).join(" ")).join(" | ")} `;
  const w = words(own);
  for (let i = 0; i + size <= w.length; i++) {
    const run = w.slice(i, i + size).join(" ");
    if (src.includes(` ${run} `)) return run;
  }
  return null;
}

/** Como evidenceKeys do Gravi, mas para texto corrido: "R$ 12.500,00." não leva o ponto final junto. */
function proseKeys(evidence: string) {
  const keys = new Set<string>();
  for (const m of evidence.matchAll(/\d(?:[\d.,]*\d)?/g)) {
    keys.add(numberKey(m[0]));
    keys.add(m[0].replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
  }
  return keys;
}

const PERCENT = /\d+(?:[.,]\d+)?\s?%/g;

/** Data AAAA-MM-DD vale como meio-dia em Brasília (mesma regra da importação manual). */
export function parseDay(day: string): Date | null {
  const d = new Date(`${day}T12:00:00-03:00`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day) return null;
  return d;
}

export interface SubmissionCheck {
  ok: boolean;
  problems: string[];
  occurredAt: Date | null;
  sourceKind: "official" | "press";
}

export function verifySubmission(
  item: SubmissionItem,
  opts: { blockedHosts?: string[]; now?: Date } = {},
): SubmissionCheck {
  const problems: string[] = [];
  const blocked = opts.blockedHosts ?? DEFAULT_BLOCKED_HOSTS;
  const now = opts.now ?? new Date();

  let url: URL | null = null;
  try {
    url = new URL(item.fonte.url);
  } catch {
    problems.push("Fonte sem endereço válido.");
  }
  if (url) {
    const host = url.hostname;
    if (url.protocol !== "https:") problems.push("A fonte precisa ser um endereço https.");
    else if (url.username || url.password) problems.push("Endereço da fonte com usuário/senha.");
    else if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":"))
      problems.push("A fonte precisa ser um site público (não IP nem rede local).");
    else if (hostBlocked(host, blocked)) problems.push(`Site não aceito como fonte: ${host}`);
    else if (item.fonte.tipo === "oficial" && !isOfficialHost(host))
      problems.push(`Fonte marcada como oficial, mas ${host} não é domínio público oficial.`);
  }

  const occurredAt = parseDay(item.data);
  if (!occurredAt) problems.push("Data inválida.");
  else {
    if (occurredAt.getTime() > now.getTime() + 36 * 3_600_000)
      problems.push("Data no futuro: informe a data do fato já ocorrido ou do anúncio.");
    if (item.tipo === "nota" && now.getTime() - occurredAt.getTime() > 366 * 86_400_000)
      problems.push("Nota sobre fato com mais de um ano: envie como sugestão, se for o caso.");
  }

  if (item.tipo === "sugestao" && !item.sugestao)
    problems.push("Sugestão sem o campo 'sugestao' (o que deveria mudar no portal).");

  // Números: tudo o que o agente escreveu precisa estar nos trechos da fonte.
  const evidence = item.trechos.join("\n");
  const keys = proseKeys(evidence);
  const own = [item.titulo, item.resumo, item.sugestao ?? ""].join("\n");
  for (const fig of extractFigures(own)) {
    if (!keys.has(fig) && !keys.has(fig.replace(/\D/g, "")))
      problems.push(`Número que não está nos trechos da fonte: ${fig}`);
  }
  const evidencePercents = new Set([...evidence.matchAll(PERCENT)].map((m) => numberKey(m[0])));
  for (const m of own.matchAll(PERCENT)) {
    if (!evidencePercents.has(numberKey(m[0])))
      problems.push(`Porcentagem que não está nos trechos da fonte: ${m[0]}`);
  }

  // Texto próprio: nada de copiar a matéria ou o documento.
  for (const [label, t] of [
    ["Resumo", item.resumo],
    ["Título", item.titulo],
  ] as const) {
    const run = copiedRun(t, item.trechos);
    if (run) problems.push(`${label} copia a fonte ("${run}"). Escreva com palavras próprias.`);
  }

  return {
    ok: problems.length === 0,
    problems,
    occurredAt,
    sourceKind: item.fonte.tipo === "oficial" ? "official" : "press",
  };
}

/** Lê OPENBOT_BLOCKED_HOSTS (separados por vírgula) e soma aos bloqueios padrão. */
export function blockedHostsFromEnv(raw: string | undefined) {
  const extra = (raw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...DEFAULT_BLOCKED_HOSTS, ...extra])];
}
