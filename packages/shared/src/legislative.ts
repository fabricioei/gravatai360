import { z } from "zod";
import { slugify } from "./format";

/** Rótulos dos enums legislativos (espelham o Prisma). */
export const OFFICE_LABEL = {
  MAYOR: "Prefeito(a)",
  VICE_MAYOR: "Vice-prefeito(a)",
  COUNCILOR: "Vereador(a)",
} as const;
export type Office = keyof typeof OFFICE_LABEL;

export const BILL_STAGE = {
  FILED: "Apresentado",
  IN_COMMITTEE: "Em comissão",
  READY_FOR_VOTE: "Pronto para votação",
  APPROVED: "Aprovado na Câmara",
  REJECTED: "Rejeitado",
  SANCTIONED: "Sancionado",
  VETOED: "Vetado",
  PARTIALLY_VETOED: "Vetado parcialmente",
  PUBLISHED: "Lei publicada",
  WITHDRAWN: "Retirado",
  ARCHIVED: "Arquivado",
} as const;
export type BillStage = keyof typeof BILL_STAGE;

export const CONTACT_CHANNEL = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  EMAIL: "E-mail",
  PHONE: "Telefone",
  WEBSITE: "Site",
  X: "X",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  OTHER: "Outro",
} as const;
export type ContactChannel = keyof typeof CONTACT_CHANNEL;

const VOTE_CHOICES = ["YES", "NO", "ABSTENTION", "ABSENT", "IMPEDED", "UNAVAILABLE"] as const;

/** Toda informação importada precisa apontar para a página pública de onde veio. */
const sourceUrl = z
  .url({ protocol: /^https$/, message: "A fonte precisa ser um endereço https público." })
  .max(2000);
const optionalUrl = sourceUrl.optional();
const isoDate = z.iso.date({ message: "Use datas no formato AAAA-MM-DD." });
const isoDateTime = z.union([z.iso.datetime({ offset: true }), z.iso.date()], {
  message: "Use data (AAAA-MM-DD) ou data e hora ISO 8601 com fuso.",
});
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug deve ter só letras minúsculas, números e hífens.")
  .max(96);
const text = (max: number) => z.string().trim().min(1).max(max);

export const LEGISLATIVE_IMPORT_FORMAT = "g360.legislativo/v1" as const;

export const legislativeImportSchema = z
  .object({
    format: z.literal(LEGISLATIVE_IMPORT_FORMAT),
    source: z.object({
      description: text(500),
      url: sourceUrl,
      retrievedAt: isoDateTime,
    }),
    parties: z
      .array(
        z.object({
          acronym: text(20),
          name: text(200),
          tseNumber: z.number().int().positive().max(99).optional(),
        }),
      )
      .default([]),
    representatives: z
      .array(
        z.object({
          slug: slug.optional(),
          fullName: text(200),
          ballotName: text(120),
          photoUrl: optionalUrl,
          photoSourceUrl: optionalUrl,
          bio: z.string().trim().max(4000).optional(),
          bioSourceUrl: optionalUrl,
          terms: z
            .array(
              z.object({
                office: z.enum(["MAYOR", "VICE_MAYOR", "COUNCILOR"]),
                party: text(20).optional(),
                startDate: isoDate,
                endDate: isoDate.optional(),
                isActive: z.boolean(),
                note: z.string().trim().max(300).optional(),
                sourceUrl,
              }),
            )
            .default([]),
          contacts: z
            .array(
              z.object({
                channel: z.enum(
                  Object.keys(CONTACT_CHANNEL) as [ContactChannel, ...ContactChannel[]],
                ),
                value: text(300),
                label: z.string().trim().max(120).optional(),
                sourceUrl,
                verifiedAt: isoDateTime,
              }),
            )
            .default([]),
          /** Resultado oficial da eleição (TSE) que deu origem ao mandato. */
          elections: z
            .array(
              z.object({
                year: z.number().int().min(1988).max(2100),
                office: z.enum(["MAYOR", "VICE_MAYOR", "COUNCILOR"]),
                turn: z.number().int().min(1).max(2).default(1),
                candidateNumber: z
                  .string()
                  .trim()
                  .regex(/^\d{2,5}$/)
                  .optional(),
                party: text(20).optional(),
                result: text(80),
                votes: z.number().int().nonnegative().optional(),
                tseCandidateId: z
                  .string()
                  .trim()
                  .regex(/^\d{1,20}$/)
                  .optional(),
                /** Soma dos bens declarados ao TSE, em reais com duas casas ("1234.56"). */
                declaredAssetsTotal: z
                  .string()
                  .regex(/^\d{1,14}\.\d{2}$/)
                  .optional(),
                declaredAssetsCount: z.number().int().nonnegative().optional(),
                sourceUrl,
                votesSourceUrl: optionalUrl,
                assetsSourceUrl: optionalUrl,
              }),
            )
            .default([]),
        }),
      )
      .default([]),
    projects: z
      .array(
        z.object({
          externalId: text(120),
          kind: text(60),
          number: z.number().int().positive(),
          year: z.number().int().min(1900).max(2100),
          summary: text(5000),
          fullTextUrl: optionalUrl,
          filedAt: isoDate.optional(),
          stage: z.enum(Object.keys(BILL_STAGE) as [BillStage, ...BillStage[]]),
          topics: z.array(text(60)).max(20).default([]),
          affectsTaxes: z.boolean().default(false),
          sourceUrl,
          authors: z
            .array(z.object({ name: text(200), representative: slug.optional() }))
            .default([]),
          documents: z
            .array(
              z.object({
                kind: text(60),
                title: text(300),
                url: sourceUrl,
                date: isoDate.optional(),
              }),
            )
            .default([]),
        }),
      )
      .default([]),
    sessions: z
      .array(
        z.object({
          externalId: text(120),
          kind: text(60),
          number: z.string().trim().max(30).optional(),
          date: isoDateTime,
          minutesUrl: optionalUrl,
          agendaUrl: optionalUrl,
          sourceUrl,
          attendance: z
            .array(
              z.object({
                representative: slug,
                present: z.boolean(),
                justification: z.string().trim().max(500).optional(),
              }),
            )
            .default([]),
        }),
      )
      .default([]),
    votes: z
      .array(
        z.object({
          project: text(120), // externalId do projeto
          session: text(120).optional(), // externalId da sessão
          representative: slug,
          choice: z.enum(VOTE_CHOICES),
          roundLabel: z.string().trim().max(60).default(""),
          result: z.string().trim().max(120).optional(),
          justification: z.string().trim().max(1000).optional(),
          votedAt: isoDateTime,
          sourceUrl,
        }),
      )
      .default([]),
    /** Leis publicadas (texto oficial em officialUrl). `project` liga ao projeto de origem (externalId). */
    laws: z
      .array(
        z.object({
          kind: text(60),
          number: z.number().int().positive(),
          year: z.number().int().min(1900).max(2100),
          summary: text(5000),
          sanctionedAt: isoDate.optional(),
          publishedAt: isoDate.optional(),
          effectiveFrom: isoDate.optional(),
          revokedAt: isoDate.optional(),
          project: text(120).optional(),
          officialUrl: sourceUrl,
        }),
      )
      .default([]),
    decrees: z
      .array(
        z.object({
          number: text(30),
          year: z.number().int().min(1900).max(2100),
          summary: text(5000),
          publishedAt: isoDate.optional(),
          officialUrl: sourceUrl,
        }),
      )
      .default([]),
  })
  .strict();

export type LegislativeImport = z.infer<typeof legislativeImportSchema>;
export type LegislativeImportInput = z.input<typeof legislativeImportSchema>;

/** Slug do representante: o informado ou derivado do nome parlamentar. */
export function representativeSlug(r: { slug?: string; ballotName: string }): string {
  return r.slug ?? slugify(r.ballotName);
}

export interface ImportIssue {
  path: string;
  message: string;
}

/**
 * Validação estrutural + coerência interna do arquivo (referências e duplicidades).
 * Referências a representantes/projetos que já existem no banco são checadas na aplicação.
 */
export function parseLegislativeImport(
  raw: unknown,
): { ok: true; data: LegislativeImport } | { ok: false; issues: ImportIssue[] } {
  const parsed = legislativeImportSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 200).map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    };
  }
  const data = parsed.data;
  const issues: ImportIssue[] = [];
  const dup = <T>(items: T[], key: (t: T) => string, label: string, path: string) => {
    const seen = new Set<string>();
    items.forEach((it, i) => {
      const k = key(it);
      if (seen.has(k)) issues.push({ path: `${path}.${i}`, message: `${label} duplicado: ${k}` });
      seen.add(k);
    });
  };
  dup(data.parties, (p) => p.acronym.toUpperCase(), "Partido", "parties");
  dup(data.representatives, representativeSlug, "Representante", "representatives");
  dup(data.projects, (p) => p.externalId, "Projeto", "projects");
  dup(
    data.projects,
    (p) => `${p.kind}|${p.number}|${p.year}`,
    "Projeto (tipo/número/ano)",
    "projects",
  );
  dup(data.sessions, (s) => s.externalId, "Sessão", "sessions");
  dup(
    data.votes,
    (v) => `${v.project}|${v.representative}|${v.votedAt}|${v.roundLabel}`,
    "Voto",
    "votes",
  );
  dup(data.laws, (l) => `${l.kind}|${l.number}|${l.year}`, "Lei (tipo/número/ano)", "laws");
  dup(data.decrees, (d) => `${d.number}|${d.year}`, "Decreto (número/ano)", "decrees");
  data.laws.forEach((l, i) => {
    if (l.revokedAt && l.effectiveFrom && l.revokedAt < l.effectiveFrom)
      issues.push({ path: `laws.${i}.revokedAt`, message: "Revogação antes da vigência." });
  });
  data.representatives.forEach((r, i) => {
    if (!r.slug && !slugify(r.ballotName))
      issues.push({
        path: `representatives.${i}.ballotName`,
        message: "Nome sem caracteres válidos para slug.",
      });
    dup(r.terms, (t) => `${t.office}|${t.startDate}`, "Mandato", `representatives.${i}.terms`);
    dup(r.contacts, (c) => `${c.channel}|${c.value}`, "Contato", `representatives.${i}.contacts`);
    r.terms.forEach((t, j) => {
      if (t.endDate && t.endDate < t.startDate)
        issues.push({
          path: `representatives.${i}.terms.${j}.endDate`,
          message: "Fim antes do início.",
        });
    });
    if (r.photoUrl && !r.photoSourceUrl)
      issues.push({
        path: `representatives.${i}.photoSourceUrl`,
        message: "Foto exige a página de origem (licença/autoria).",
      });
  });
  return issues.length ? { ok: false, issues } : { ok: true, data };
}

export type LawValidity =
  | "REVOKED"
  | "NOT_YET"
  | "IN_FORCE"
  | "EXPIRED"
  | "UNCONSTITUTIONAL"
  | "NO_EFFECT"
  | "UNKNOWN";
export const LAW_VALIDITY: Record<LawValidity, string> = {
  REVOKED: "Revogada",
  NOT_YET: "Ainda não vigente",
  IN_FORCE: "Em vigor",
  EXPIRED: "Vigência esgotada",
  UNCONSTITUTIONAL: "Declarada inconstitucional",
  NO_EFFECT: "Sem efeito",
  UNKNOWN: "Vigência não informada",
};

/**
 * Converte a situação publicada no portal oficial de legislação ("EM VIGOR", "REVOGADA",
 * "REVOGADO", "VIGÊNCIA ESGOTADA", "INCONSTITUCIONAL - ADIN …", "SEM EFEITO") na situação do portal.
 * Texto desconhecido devolve null: nesse caso valem só as datas.
 */
export function sourceValidity(status: string | null | undefined): LawValidity | null {
  const s = (status ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
  if (!s) return null;
  if (s.startsWith("EM VIGOR")) return "IN_FORCE";
  if (s.startsWith("REVOGAD")) return "REVOKED";
  if (s.startsWith("VIGENCIA ESGOTADA")) return "EXPIRED";
  if (s.startsWith("INCONSTITUCIONAL")) return "UNCONSTITUTIONAL";
  if (s.startsWith("SEM EFEITO")) return "NO_EFFECT";
  return null;
}

/**
 * Situação de vigência. Quando o portal oficial de legislação informa a situação (sourceStatus),
 * ela vale. Sem isso, usamos SOMENTE as datas informadas na fonte: sem data de início de vigência
 * não afirmamos que a lei está em vigor.
 * As datas da lei são colunas DATE (dia em UTC); "hoje" é o dia no fuso de Brasília.
 */
export function lawValidity(
  law: { effectiveFrom?: Date | null; revokedAt?: Date | null; sourceStatus?: string | null },
  today: Date = new Date(),
): LawValidity {
  const fromSource = sourceValidity(law.sourceStatus);
  if (fromSource) return fromSource;
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const t = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(today);
  if (law.revokedAt && day(law.revokedAt) <= t) return "REVOKED";
  if (!law.effectiveFrom) return "UNKNOWN";
  return day(law.effectiveFrom) > t ? "NOT_YET" : "IN_FORCE";
}
