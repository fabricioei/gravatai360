import { z } from "zod";
import { emailSchema } from "./schemas";

/**
 * Campanha "Gravataí pela Vida — Resgate Voluntário" (/resgate-voluntario).
 * Textos fixos pedidos pela campanha e regras puras (sem banco), usadas pela web e pelos testes.
 */
export const RESCUE = {
  path: "/resgate-voluntario",
  name: "Gravataí pela Vida",
  headline: "Quando alguém precisa de socorro, ninguém pergunta quem governa.",
  subtitle:
    "Juntos, podemos garantir que o resgate voluntário de Gravataí continue, com segurança e reconhecimento, em qualquer gestão.",
  motto: "Governos passam. A necessidade de salvar vidas permanece.",
  ogTitle: "Gravataí pela Vida — Eu Apoio o Resgate Voluntário",
  ogDescription:
    "Acompanhe a proposta, participe e apoie uma política permanente de resgate voluntário em Gravataí.",
  petitionTitle: "Por uma política permanente de resgate voluntário em Gravataí",
  petitionText:
    "Manifestamos nosso apoio à criação de uma política pública municipal que permita a integração dos grupos de resgate voluntário à rede de urgência e emergência, com regras claras, regulação médica, fiscalização e segurança para a população.",
  /** Aviso obrigatório: o abaixo-assinado não é iniciativa popular formal. */
  petitionNotice:
    "Esta é uma manifestação de apoio da população. Ela não é um projeto de lei de iniciativa popular e não substitui os requisitos legais desse instrumento.",
  contactTemplate:
    "Olá, vereador(a). Gostaria de conhecer seu posicionamento sobre a proposta de transformar o resgate voluntário em uma política pública permanente de Gravataí, com segurança jurídica, regulação médica e fiscalização. Como cidadão, considero importante acompanhar esse debate.",
  hashtags: ["GravataiPelaVida", "EuApoio", "SoQueremosSalvarVidas"],
  emergency: "Em caso de emergência, ligue 192 (SAMU).",
} as const;

/** Versão do texto de consentimento do abaixo-assinado (muda quando o texto mudar). */
export const RESCUE_CONSENT_VERSION = "2026-12-04";

/** Grupos citados pela campanha (o mural pergunta para quem é o apoio). */
export const RESCUE_GROUPS = [
  { value: "anjos-do-asfalto", label: "Anjos do Asfalto" },
  { value: "cvsr-rs", label: "CVSR-RS (Corpo Voluntário de Socorro e Resgate)" },
  { value: "ambos", label: "Todos os grupos de resgate voluntário" },
] as const;
export type RescueGroup = (typeof RESCUE_GROUPS)[number]["value"];

/** Instituições de resgate voluntário citadas pela campanha, com o logo usado na página e nas molduras. */
export const RESCUE_INSTITUTIONS = [
  {
    value: "anjos-do-asfalto",
    name: "Anjos do Asfalto",
    full: "Associação de Resgate Metropolitano Anjos do Asfalto",
    logo: "/resgate/grupos/anjos-do-asfalto.webp",
    facts: [
      "Faz resgates voluntários em Gravataí, Cachoeirinha e outras cidades da Região Metropolitana.",
      "Suspendeu as atividades depois da notificação de interdição da Secretaria da Saúde de Gravataí, em 17/11/2026.",
      "Diz que quer regularizar o que for necessário e voltar a atender com segurança.",
    ],
    source: {
      label: "ABC+, 25/11/2026",
      url: "https://www.abcmais.com/regiao/grupo-voluntario-anjos-do-asfalto-suspende-resgates-apos-interdicao-em-gravatai-prefeitura-aponta-falta-de-regulacao-medica/",
    },
    links: [
      { label: "Instagram", url: "https://www.instagram.com/resgateadf/" },
      { label: "Facebook", url: "https://www.facebook.com/resgateadf/" },
    ],
    /** Post público do próprio grupo, exibido pela incorporação oficial do Instagram (não copiamos a foto). */
    post: "Df-HmCkNbbj",
  },
  {
    value: "cvsr-rs",
    name: "CVSR-RS",
    full: "Corpo Voluntário de Socorro e Resgate",
    logo: "/resgate/grupos/cvsr-rs.webp",
    facts: [
      "Atua desde 2001, com cerca de 70 voluntários formados em atendimento pré-hospitalar e suporte básico de vida.",
      "Atendia de 60 a 80 ocorrências por mês em Gravataí, Cachoeirinha e na RS-118, de quinta às 8h a domingo às 20h.",
      "Suspendeu as atividades em 23/11/2026, após interdição da Vigilância Sanitária de Gravataí.",
    ],
    source: {
      label: "Encontra Cachoeirinha, 27/11/2026 (dados informados pela presidente do grupo)",
      url: "https://www.encontracachoeirinha.com.br/resgate-voluntario-em-gravatai-segundo-grupo-e-interditado/",
    },
    links: [
      { label: "Instagram", url: "https://www.instagram.com/corpovoluntarioresgate/" },
      { label: "Facebook", url: "https://www.facebook.com/cvsrrs/" },
    ],
    post: "DgNSNEzBJtY",
  },
] as const;

/**
 * Impacto social dos grupos, só com números publicados por terceiros (fonte, data e quem informou).
 * Números de datas diferentes não são somados nem projetados.
 */
export const RESCUE_IMPACT = {
  groups: [
    {
      group: "anjos-do-asfalto",
      items: [
        {
          figure: "cerca de 170",
          label: "voluntários",
          source: {
            label: "Beta Redação, 17/06/2026",
            url: "https://www.betaredacao.com.br/anjos-do-asfalto/",
          },
        },
        {
          figure: "1.000",
          label: "atendimentos em 2023, antes do fim do ano",
          source: {
            label: "+MTR, 28/12/2023",
            url: "https://maismateria.com.br/anjos-do-asfalto-registram-mil-atendimentos-antes-do-encerramento-de-2023/",
          },
        },
        {
          figure: "desde 2004",
          label: "salvando vidas no trânsito da região",
          source: {
            label: "Beta Redação, 17/06/2026",
            url: "https://www.betaredacao.com.br/anjos-do-asfalto/",
          },
        },
      ],
    },
    {
      group: "cvsr-rs",
      items: [
        {
          figure: "cerca de 70",
          label: "voluntários formados em atendimento pré-hospitalar",
          source: {
            label: "Encontra Cachoeirinha, 27/11/2026 (informado pela presidente)",
            url: "https://www.encontracachoeirinha.com.br/resgate-voluntario-em-gravatai-segundo-grupo-e-interditado/",
          },
        },
        {
          figure: "60 a 80",
          label: "ocorrências por mês em Gravataí, Cachoeirinha e na RS-118",
          source: {
            label: "Encontra Cachoeirinha, 27/11/2026 (informado pela presidente)",
            url: "https://www.encontracachoeirinha.com.br/resgate-voluntario-em-gravatai-segundo-grupo-e-interditado/",
          },
        },
        {
          figure: "desde 2001",
          label: "atendendo em Gravataí (fundado em 10/03/2001)",
          source: {
            label: "Giro de Gravataí, 24/11/2026",
            url: "https://girodegravatai.com.br/corpo-voluntario-de-socorro-e-resgate-tambem-suspende-atendimentos-em-gravatai-apos-interdicao-da-vigilancia-sanitaria-entenda-a-acao/",
          },
        },
      ],
    },
  ],
  together: {
    figures: [
      { figure: "cerca de 270", label: "voluntários parados" },
      { figure: "5", label: "ambulâncias paradas" },
    ],
    text: "Soma dos dois grupos impedidos de atuar desde as interdições de novembro de 2026, segundo a reportagem.",
    source: {
      label: "Agora no Vale, 26/11/2026",
      url: "https://agoranovale.com.br/noticias/riograndedosul/anjos-do-asfalto-e-outros-socorristas-voluntarios-sao-impedidos-de-atuar-no-rs/",
    },
  },
} as const;

export const RESCUE_STEP_STATUS_LABEL = {
  DONE: "Concluído",
  IN_PROGRESS: "Em andamento",
  PENDING: "Pendente",
  AWAITING_DEFINITION: "Aguardando definição",
} as const;

export const RESCUE_STANCE_LABEL = {
  SUPPORT: "Apoio declarado",
  AGAINST: "Contrário declarado",
  NONE_FOUND: "Sem manifestação pública localizada",
  AWAITING_VOTE: "Aguardando votação",
} as const;

export const RESCUE_COMMITMENT_STATUS_LABEL = {
  FULFILLED: "Cumprido",
  IN_PROGRESS: "Em andamento",
  AWAITING_RESPONSE: "Aguardando resposta",
  DEADLINE_PASSED_UNPROVEN: "Prazo encerrado sem comprovação de cumprimento",
} as const;

export const RESCUE_DOC_CATEGORY_LABEL = {
  BILL: "Projeto de lei",
  HEARING_MINUTES: "Ata de audiência pública",
  COURT_DECISION: "Decisão judicial pública",
  LEGAL_OPINION: "Parecer",
  NEWS: "Notícia",
  OFFICIAL_NOTE: "Nota oficial",
  REGULARIZATION: "Documento de regularização",
  PARTICIPATION_REPORT: "Relatório de participação popular",
  OTHER: "Outro",
} as const;

/** Pontos necessários para uma solução definitiva ("Como podemos resolver?"). */
export const RESCUE_PILLARS = [
  {
    slug: "marco-legal",
    title: "Marco legal municipal",
    text: "Uma lei que reconheça o serviço voluntário e diga quem pode atuar e como.",
  },
  {
    slug: "seguranca-juridica",
    title: "Segurança jurídica",
    text: "Regras claras para os voluntários, para o Município e para quem é atendido.",
  },
  {
    slug: "regulacao-medica",
    title: "Regulação médica",
    text: "Cada atendimento orientado pela regulação médica oficial da rede de urgência.",
  },
  {
    slug: "protocolos",
    title: "Protocolos operacionais",
    text: "Procedimentos padronizados de atendimento, registro e transporte.",
  },
  {
    slug: "licenciamento-sanitario",
    title: "Licenciamento sanitário",
    text: "Veículos, equipamentos e bases com licença e fiscalização da vigilância sanitária.",
  },
  {
    slug: "capacitacao",
    title: "Capacitação dos voluntários",
    text: "Formação reconhecida e reciclagem periódica de quem atende.",
  },
  {
    slug: "integracao-rede",
    title: "Integração com SAMU, UPAs e hospitais",
    text: "Fluxo combinado para que o voluntário some à rede, sem sobreposição.",
  },
  {
    slug: "conselho-de-saude",
    title: "Participação do Conselho Municipal de Saúde",
    text: "Acompanhamento e controle social pelo Conselho Municipal de Saúde.",
  },
] as const;

export const RESCUE_AUTHOR_KINDS = [
  { value: "morador", label: "Morador(a)" },
  { value: "especialista", label: "Especialista" },
  { value: "organizacao", label: "Organização" },
] as const;

/** Formatos de imagem da moldura "Eu apoio". */
export const RESCUE_FORMATS = {
  quadrado: { label: "Quadrado", hint: "1080 × 1080, feed e WhatsApp", width: 1080, height: 1080 },
  stories: { label: "Stories", hint: "1080 × 1920, status e stories", width: 1080, height: 1920 },
  perfil: { label: "Perfil", hint: "Circular, foto de perfil", width: 1080, height: 1080 },
} as const;
export type RescueFormat = keyof typeof RESCUE_FORMATS;
export const RESCUE_FRAME_THEMES = ["red", "blue", "white"] as const;
export type RescueFrameTheme = (typeof RESCUE_FRAME_THEMES)[number];

/** Menor contagem divulgada por bairro: abaixo disso mostra "menos de 3", para ninguém ser identificado. */
export const RESCUE_MIN_PUBLIC_COUNT = 3;

export function publicCount(n: number): number | null {
  return n >= RESCUE_MIN_PUBLIC_COUNT ? n : null;
}

/**
 * E-mail normalizado só para evitar assinatura duplicada: minúsculo, sem "+etiqueta" e, no Gmail, sem
 * pontos (o Gmail ignora os dois). O e-mail enviado continua sendo o que a pessoa digitou.
 */
export function normalizeEmailForDedupe(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  local = local.split("+")[0] ?? local;
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** Nome do bairro como chave de agrupamento: sem acento, minúsculo, espaços simples, sem "bairro". */
export function neighborhoodKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^bairro\s+/, "")
    .replace(/\s+/g, " ");
}

/** Nome próprio sem excesso de espaços e com limite de tamanho. */
const cleanText = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, `Use no máximo ${max} caracteres.`));

const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true" || v === "1");

export const rescueSignatureSchema = z.object({
  name: cleanText(120).pipe(z.string().min(3, "Informe seu nome.")),
  neighborhood: cleanText(80).pipe(z.string().min(2, "Informe seu bairro.")),
  email: z.string().trim().pipe(emailSchema),
  message: cleanText(500).optional(),
  consent: z.literal("on", {
    error: "Para assinar, é preciso autorizar o tratamento dos dados.",
  }),
  publishName: checkbox,
  website: z.string().max(0).optional(), // armadilha para robôs
  startedAt: z.coerce.number().optional(), // quando o formulário apareceu (robôs enviam rápido demais)
});
export type RescueSignatureInput = z.infer<typeof rescueSignatureSchema>;

export const rescueMessageSchema = z
  .object({
    name: cleanText(80).optional(),
    neighborhood: cleanText(80).optional(),
    supportFor: z.enum(RESCUE_GROUPS.map((g) => g.value) as [RescueGroup, ...RescueGroup[]]),
    message: cleanText(500).optional(),
    publishConsent: z.literal("on", {
      error: "Marque a autorização para publicar o recado no mural.",
    }),
    photoConsent: checkbox,
    website: z.string().max(0).optional(),
    startedAt: z.coerce.number().optional(),
  })
  .refine((v) => Boolean(v.message) || v.photoConsent, {
    message: "Escreva uma mensagem ou autorize a publicação da sua foto.",
    path: ["message"],
  });

export const rescueSuggestionSchema = z.object({
  pillar: z.enum(RESCUE_PILLARS.map((p) => p.slug) as [string, ...string[]]),
  authorKind: z.enum(["morador", "especialista", "organizacao"]),
  name: cleanText(120).optional(),
  organization: cleanText(160).optional(),
  text: cleanText(3000).pipe(z.string().min(20, "Escreva ao menos 20 caracteres.")),
  publishName: checkbox,
  website: z.string().max(0).optional(),
  startedAt: z.coerce.number().optional(),
});

/** Robô: preencheu a armadilha ou enviou em menos de 3 s depois de abrir o formulário. */
export function looksAutomated(
  input: { website?: string; startedAt?: number },
  now = Date.now(),
): boolean {
  if (input.website) return true;
  if (input.startedAt && now - input.startedAt < 3000) return true;
  return false;
}

/**
 * Posição da foto dentro da moldura (modo "cobrir"): escala mínima que preenche a área, vezes o zoom,
 * deslocada pelo arraste (em fração da área) e presa às bordas para nunca aparecer fundo vazio.
 */
export function coverPlacement(
  img: { width: number; height: number },
  box: { width: number; height: number },
  zoom: number,
  offset: { x: number; y: number },
) {
  const z0 = Math.max(1, Math.min(zoom, 4));
  const scale = Math.max(box.width / img.width, box.height / img.height) * z0;
  const w = img.width * scale;
  const h = img.height * scale;
  const maxX = (w - box.width) / 2;
  const maxY = (h - box.height) / 2;
  const dx = Math.max(-maxX, Math.min(maxX, offset.x * box.width));
  const dy = Math.max(-maxY, Math.min(maxY, offset.y * box.height));
  return {
    x: (box.width - w) / 2 + dx,
    y: (box.height - h) / 2 + dy,
    width: w,
    height: h,
  };
}

/** Série diária acumulada (para "evolução da campanha"), preenchendo dias sem registro. */
export function dailyCumulative(
  rows: { day: string; count: number }[],
): { day: string; count: number; total: number }[] {
  if (rows.length === 0) return [];
  const sorted = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  const byDay = new Map(sorted.map((r) => [r.day, r.count]));
  const out: { day: string; count: number; total: number }[] = [];
  const start = new Date(`${sorted[0]!.day}T00:00:00Z`);
  const end = new Date(`${sorted[sorted.length - 1]!.day}T00:00:00Z`);
  let total = 0;
  for (let d = start; d <= end; d = new Date(d.getTime() + 86_400_000)) {
    const key = d.toISOString().slice(0, 10);
    const count = byDay.get(key) ?? 0;
    total += count;
    out.push({ day: key, count, total });
  }
  return out;
}

/** Faixas do mapa (5 tons de um só azul). Bairros com menos de 3 assinaturas não recebem faixa. */
export const RESCUE_SUPPORT_BANDS = [
  "#dbe6f7",
  "#a9c2ea",
  "#6d93d6",
  "#3363b8",
  "#0a2a66",
] as const;

/** Limites das faixas a partir do maior bairro (sempre inteiros, crescentes). */
export function supportBreaks(max: number): number[] {
  if (max < 3) return [];
  const step = Math.max(Math.ceil(max / 5), 1);
  const raw = [1, 2, 3, 4].map((i) => Math.max(3, i * step)).concat(max);
  return [...new Set(raw)].filter((b) => b <= max).sort((a, b) => a - b);
}

/** Cor da faixa: espalha as faixas existentes pelos 5 tons (a última é sempre o tom mais escuro). */
export function bandColor(band: number, total: number): string {
  const ramp = RESCUE_SUPPORT_BANDS;
  if (total <= 1) return ramp[ramp.length - 1]!;
  return ramp[Math.round((band * (ramp.length - 1)) / (total - 1))]!;
}

export function bandOf(count: number | null, breaks: number[]): number | null {
  if (count === null || breaks.length === 0) return null;
  const i = breaks.findIndex((b) => count <= b);
  return i === -1 ? breaks.length - 1 : i;
}

// ——— Monitor de novidades (OpenBot → revisão humana) ———

export const RESCUE_UPDATES_FORMAT = "g360.resgate/v1";
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((u) => u.startsWith("https://"), "Use um link https.");

/** Lote de novidades enviado pelo agente. Tudo entra como pendente; só vai ao ar com aprovação. */
export const rescueUpdatesBatchSchema = z.object({
  formato: z.literal(RESCUE_UPDATES_FORMAT),
  itens: z
    .array(
      z.object({
        titulo: z.string().trim().min(8).max(200),
        resumo: z.string().trim().min(20).max(1000),
        fonte_url: httpsUrl,
        fonte_nome: z.string().trim().min(2).max(120),
        documento_url: httpsUrl.optional(),
      }),
    )
    .min(1)
    .max(10),
});
export type RescueUpdatesBatch = z.infer<typeof rescueUpdatesBatchSchema>;
