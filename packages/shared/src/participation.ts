/**
 * Participação cidadã: validação, rótulos e triagem automática de conteúdo.
 *
 * A triagem automática NUNCA publica nem rejeita sozinha: só marca sinais para a moderação humana.
 * Todo conteúdo enviado por cidadão começa pendente e só aparece depois de aprovado.
 */
import { z } from "zod";

export const IDEA_CATEGORIES = [
  "Saúde",
  "Educação",
  "Mobilidade e trânsito",
  "Segurança",
  "Meio ambiente",
  "Zeladoria e iluminação",
  "Cultura, esporte e lazer",
  "Assistência social",
  "Habitação e urbanismo",
  "Economia e emprego",
  "Transparência e gestão",
  "Outro",
] as const;

const text = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label}: escreva ao menos ${min} caracteres.`)
    .max(max, `${label}: use no máximo ${max} caracteres.`);
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}: use no máximo ${max} caracteres.`)
    .transform((v) => v || undefined)
    .optional();

export const ideaSchema = z.object({
  title: text(10, 120, "Título"),
  category: z.enum(IDEA_CATEGORIES, { message: "Escolha uma categoria." }),
  problem: text(30, 2000, "Problema"),
  proposal: text(30, 3000, "Proposta"),
  justification: optionalText(2000, "Justificativa"),
  beneficiaries: optionalText(500, "Quem se beneficia"),
  estimatedCosts: optionalText(500, "Custos estimados"),
  competence: optionalText(300, "De quem é a competência"),
  references: optionalText(1000, "Referências"),
});
export type IdeaInput = z.infer<typeof ideaSchema>;

export const questionSchema = z.object({
  representativeId: z.string().min(1, "Escolha para quem é a pergunta.").max(64),
  subject: text(10, 120, "Assunto"),
  body: text(30, 2000, "Pergunta"),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
});
export type QuestionInput = z.infer<typeof questionSchema>;

export const consultationSchema = z
  .object({
    title: text(10, 160, "Título"),
    description: text(30, 5000, "Descrição"),
    opensAt: z.iso.datetime({ offset: true, message: "Data de abertura inválida." }),
    closesAt: z.iso.datetime({ offset: true, message: "Data de encerramento inválida." }),
    projectId: z.string().max(64).optional(),
  })
  .refine((c) => new Date(c.closesAt) > new Date(c.opensAt), {
    path: ["closesAt"],
    message: "O encerramento precisa ser depois da abertura.",
  });

export const MODERATION_LABEL = {
  PENDING: "Aguardando moderação",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
  ESCALATED: "Em análise da equipe",
} as const;

/** Perguntas visíveis ao público (aprovadas, públicas). */
export const PUBLIC_QUESTION_STATUSES = [
  "FORWARDING_AUTHORIZED",
  "DELIVERED",
  "AWAITING_RESPONSE",
  "ANSWERED",
  "PUBLISHED",
  "FOLLOW_UP",
] as const;

/** Limites por pessoa em 24 horas (contra spam e abuso). */
export const PARTICIPATION_DAILY_LIMIT = { idea: 3, question: 5, report: 5, comment: 20 } as const;

export interface ContentSignal {
  key: string;
  label: string;
}

/**
 * Sinais para a moderação. Não decide nada: só destaca o que precisa de olhar humano.
 * Dados pessoais de terceiros (CPF, telefone, e-mail) não podem ser publicados.
 */
export function contentSignals(...parts: (string | undefined | null)[]): ContentSignal[] {
  const all = parts.filter(Boolean).join("\n");
  const signals: ContentSignal[] = [];
  if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(all))
    signals.push({ key: "cpf", label: "Parece conter CPF" });
  if (/(\(?\b\d{2}\)?\s?)?\b9?\d{4}[-\s]?\d{4}\b/.test(all))
    signals.push({ key: "phone", label: "Parece conter telefone" });
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(all))
    signals.push({ key: "email", label: "Parece conter e-mail" });
  const links = all.match(/https?:\/\/\S+/g) ?? [];
  if (links.length > 2) signals.push({ key: "links", label: `${links.length} links` });
  const letters = all.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length > 40 && letters === letters.toUpperCase())
    signals.push({ key: "caps", label: "Todo em maiúsculas" });
  if (/(.)\1{9,}/.test(all)) signals.push({ key: "repeat", label: "Caracteres repetidos" });
  return signals;
}

/** Protocolo interno legível (não é protocolo oficial do órgão). */
export function questionProtocol(now: Date, random: () => number = Math.random) {
  const y = now.getUTCFullYear();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(random() * alphabet.length)];
  return `G360-${y}-${s}`;
}

export function consultationState(c: { opensAt: Date; closesAt: Date }, now = new Date()) {
  if (now < c.opensAt) return "SCHEDULED" as const;
  if (now >= c.closesAt) return "CLOSED" as const;
  return "OPEN" as const;
}
