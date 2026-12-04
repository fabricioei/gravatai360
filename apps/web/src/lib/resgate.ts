import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma, type Prisma } from "@g360/database";
import {
  RESCUE,
  bandOf,
  hasPermission,
  neighborhoodKey,
  normalizeEmailForDedupe,
  publicCount,
  supportBreaks,
} from "@g360/shared";
import { notFound } from "next/navigation";
import { getViewer } from "./authz";
import { listActiveByOffice } from "./legislative";
import { SITE } from "./site";

/** Endereço absoluto de uma página da campanha. */
export const rescueUrl = (path = "") => `${SITE.url}${RESCUE.path}${path}`;

/** Token aleatório que vai no link do e-mail; no banco fica só o hash. */
export function newToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Hash do e-mail com segredo do servidor: impede assinatura duplicada sem guardar o e-mail. */
export function emailHash(email: string) {
  return createHmac("sha256", `${process.env.BETTER_AUTH_SECRET ?? ""}:resgate`)
    .update(normalizeEmailForDedupe(email))
    .digest("hex");
}

/** Hash do código anônimo do aparelho (contador de apoiadores únicos). */
export function deviceHash(deviceId: string) {
  return createHmac("sha256", `${process.env.BETTER_AUTH_SECRET ?? ""}:resgate-aparelho`)
    .update(deviceId)
    .digest("hex")
    .slice(0, 40);
}

// ——— Configurações editáveis (textos e vínculos) ———

export interface ProposalSettings {
  /** Projeto de lei do módulo legislativo (quando protocolado e importado). */
  projectId: string | null;
  protocolNumber: string | null;
  officialUrl: string | null;
  fullTextUrl: string | null;
  justificationUrl: string | null;
  /** Situação atual em uma frase, conferida pela equipe. */
  statusText: string | null;
  statusSourceUrl: string | null;
  costText: string;
}

export const DEFAULT_PROPOSAL: ProposalSettings = {
  projectId: null,
  protocolNumber: null,
  officialUrl: null,
  fullTextUrl: null,
  justificationUrl: null,
  statusText: null,
  statusSourceUrl: null,
  costText:
    "A proposta prevê que os grupos arquem com seus próprios custos operacionais, utilizando a estrutura de regulação e integração já existente na rede pública. O impacto financeiro para o Município depende de análise técnica e fiscal, que ainda não foi publicada.",
};

export interface CampaignSettings {
  /** Campanha visível ao público. Desligada, as páginas somem para visitantes (a equipe ainda vê). */
  published: boolean;
  /** Link para a campanha original da GPSRS (sem migrar dados de lá). */
  partnerUrl: string | null;
  partnerLabel: string | null;
  /** Desliga novas assinaturas (ex.: depois da entrega do relatório). */
  petitionOpen: boolean;
  /** Foto real e autorizada das equipes para a primeira dobra (sem foto, a dobra é só tipográfica). */
  heroImageUrl: string | null;
  heroImageAlt: string | null;
  heroImageCredit: string | null;
}
export const DEFAULT_CAMPAIGN: CampaignSettings = {
  published: true,
  partnerUrl: "https://www.gpsrs.com.br/eu-apoio",
  partnerLabel: "Campanha Eu Apoio (GPSRS)",
  petitionOpen: true,
  heroImageUrl: null,
  heroImageAlt: null,
  heroImageCredit: null,
};

export async function getSetting<T extends object>(key: string, fallback: T): Promise<T> {
  const row = await prisma.rescueSetting.findUnique({ where: { key } }).catch(() => null);
  if (!row || typeof row.value !== "object" || row.value === null) return fallback;
  return { ...fallback, ...(row.value as Partial<T>) };
}

export async function saveSetting(key: string, value: object, actorId: string) {
  await prisma.rescueSetting.upsert({
    where: { key },
    create: { key, value: value as Prisma.InputJsonValue, updatedById: actorId },
    update: { value: value as Prisma.InputJsonValue, updatedById: actorId },
  });
}

// ——— Leituras públicas ———

export async function listFrames() {
  return prisma.rescueFrame.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { slug: true, phrase: true, tagline: true, theme: true },
  });
}

/** Números da primeira dobra, todos calculados do banco a cada visita. */
export async function campaignStats() {
  const [signatures, devices, neighborhoods, messages, steps, lastSignature] = await Promise.all([
    prisma.rescueSignature.count({ where: { confirmedAt: { not: null } } }),
    prisma.rescueSupporterDevice.count(),
    prisma.rescueSignature
      .groupBy({ by: ["neighborhoodKey"], where: { confirmedAt: { not: null } } })
      .then((r) => r.length),
    prisma.rescueMessage.count({ where: { moderation: "APPROVED" } }),
    prisma.rescueTimelineStep.findMany({
      orderBy: { sortOrder: "asc" },
      select: { title: true, status: true, sortOrder: true, updatedAt: true },
    }),
    prisma.rescueSignature.findFirst({
      where: { confirmedAt: { not: null } },
      orderBy: { confirmedAt: "desc" },
      select: { confirmedAt: true },
    }),
  ]);
  // Etapa atual: a última em andamento; se não houver, a última concluída.
  const current =
    [...steps].reverse().find((s) => s.status === "IN_PROGRESS") ??
    [...steps].reverse().find((s) => s.status === "DONE") ??
    null;
  const done = steps.filter((s) => s.status === "DONE").length;
  return {
    signatures,
    devices,
    neighborhoods,
    messages,
    steps: steps.length,
    stepsDone: done,
    current,
    lastSignatureAt: lastSignature?.confirmedAt ?? null,
  };
}
export type CampaignStats = Awaited<ReturnType<typeof campaignStats>>;

export interface MuralItem {
  id: string;
  kind: "recado" | "assinatura";
  name: string | null;
  neighborhood: string | null;
  supportFor: string | null;
  message: string | null;
  photoUrl: string | null;
  createdAt: Date;
}

/** Mural: recados aprovados + mensagens aprovadas do abaixo-assinado (nome só com autorização). */
export async function listMural(limit = 24): Promise<MuralItem[]> {
  const [messages, signatures] = await Promise.all([
    prisma.rescueMessage.findMany({
      where: { moderation: "APPROVED" },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.rescueSignature.findMany({
      where: { confirmedAt: { not: null }, messageModeration: "APPROVED", message: { not: null } },
      orderBy: { confirmedAt: "desc" },
      take: limit,
      select: {
        id: true,
        name: true,
        neighborhood: true,
        message: true,
        publishName: true,
        confirmedAt: true,
      },
    }),
  ]);
  const items: MuralItem[] = [
    ...messages.map((m) => ({
      id: m.id,
      kind: "recado" as const,
      name: m.name,
      neighborhood: m.neighborhood,
      supportFor: m.supportFor,
      message: m.message,
      photoUrl: m.photoKey && m.photoConsent ? `/api/fotos/${m.photoKey}` : null,
      createdAt: m.createdAt,
    })),
    ...signatures.map((s) => ({
      id: s.id,
      kind: "assinatura" as const,
      name: s.publishName ? s.name : null,
      neighborhood: s.neighborhood,
      supportFor: null,
      message: s.message,
      photoUrl: null,
      createdAt: s.confirmedAt!,
    })),
  ];
  return items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
}

/** Assinaturas confirmadas por bairro (só agregado). */
export async function signaturesByNeighborhood() {
  const rows = await prisma.rescueSignature.groupBy({
    by: ["neighborhoodKey"],
    where: { confirmedAt: { not: null } },
    _count: { _all: true },
  });
  // Nome de exibição: a grafia mais usada de cada bairro.
  const names = await prisma.rescueSignature.groupBy({
    by: ["neighborhoodKey", "neighborhood"],
    where: { confirmedAt: { not: null } },
    _count: { _all: true },
  });
  const best = new Map<string, { name: string; n: number }>();
  for (const r of names) {
    const cur = best.get(r.neighborhoodKey);
    if (!cur || r._count._all > cur.n)
      best.set(r.neighborhoodKey, { name: r.neighborhood, n: r._count._all });
  }
  return rows
    .map((r) => ({
      key: r.neighborhoodKey,
      name: best.get(r.neighborhoodKey)?.name ?? r.neighborhoodKey,
      count: r._count._all,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
}

/** Assinaturas confirmadas por dia (fuso de Brasília). */
export async function signaturesByDay() {
  const rows = await prisma.$queryRaw<{ day: string; count: bigint }[]>`
    SELECT to_char(("confirmedAt" AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day,
           count(*) AS count
      FROM rescue_signatures
     WHERE "confirmedAt" IS NOT NULL
     GROUP BY 1
     ORDER BY 1`;
  return rows.map((r) => ({ day: r.day, count: Number(r.count) }));
}

/** Bairros já cadastrados no portal (sugestões no campo; o campo continua livre). */
export async function neighborhoodSuggestions() {
  const rows = await prisma.neighborhood
    .findMany({ orderBy: { name: "asc" }, select: { name: true } })
    .catch(() => []);
  return rows.map((r) => r.name);
}

// ——— Etapa 2: vereadores, compromissos, documentos, indicadores, sugestões ———

/**
 * Vereadores em exercício com o posicionamento público documentado (separado do voto oficial).
 * Sem registro de posicionamento = "Sem manifestação pública localizada" (nunca oposição).
 */
export async function rescueCouncilors(projectId: string | null) {
  const reps = await listActiveByOffice(["COUNCILOR"]).catch(() => []);
  if (reps.length === 0) return [];
  const ids = reps.map((r) => r.id);
  const [positions, contacts, votes] = await Promise.all([
    prisma.rescueRepPosition.findMany({ where: { representativeId: { in: ids } } }),
    prisma.representativeContact.findMany({
      where: {
        representativeId: { in: ids },
        isInstitutional: true,
        channel: { in: ["EMAIL", "WHATSAPP", "PHONE", "WEBSITE"] },
      },
      orderBy: { channel: "asc" },
    }),
    projectId
      ? prisma.legislativeVote.findMany({
          where: { projectId, representativeId: { in: ids }, project: { status: "PUBLISHED" } },
          orderBy: { votedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);
  const pos = new Map(positions.map((p) => [p.representativeId, p]));
  return reps.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.ballotName,
    photoUrl: r.photoUrl,
    party: r.term.party?.acronym ?? null,
    position: pos.get(r.id) ?? null,
    contacts: contacts.filter((c) => c.representativeId === r.id),
    votes: votes.filter((v) => v.representativeId === r.id),
  }));
}
export type RescueCouncilor = Awaited<ReturnType<typeof rescueCouncilors>>[number];

export async function listCommitments() {
  return prisma.rescueCommitment.findMany({
    where: { published: true },
    orderBy: [{ announcedAt: "desc" }, { createdAt: "desc" }],
  });
}

export interface DocFilters {
  q?: string;
  category?: string;
  from?: string;
  to?: string;
}

export async function listDocuments(f: DocFilters = {}, take = 200) {
  const date: { gte?: Date; lte?: Date } = {};
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) date.gte = new Date(`${f.from}T00:00:00Z`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) date.lte = new Date(`${f.to}T00:00:00Z`);
  const q = f.q?.trim().slice(0, 80);
  return prisma.rescueDocument.findMany({
    where: {
      published: true,
      ...(f.category ? { category: f.category as never } : {}),
      ...(date.gte || date.lte ? { date } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { summary: { contains: q, mode: "insensitive" as const } },
              { sourceLabel: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ date: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take,
  });
}

export async function listIndicators() {
  return prisma.rescueIndicator.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function listApprovedSuggestions() {
  return prisma.rescueSuggestion.findMany({
    where: { moderation: "APPROVED" },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
}

// ——— Etapa 3: mapa por bairro, evolução, novidades ———

/**
 * Bairros com contorno oficial cadastrado, com a contagem agregada de assinaturas confirmadas.
 * Nunca há ponto ou endereço: só o total do bairro, e "menos de 3" fica sem número.
 */
export async function supportGeo() {
  const [hoods, counts] = await Promise.all([
    prisma.$queryRaw<{ name: string; slug: string; geo: string }[]>`
      SELECT name, slug, ST_AsGeoJSON(boundary, 5) AS geo
        FROM neighborhoods WHERE boundary IS NOT NULL ORDER BY name`.catch(() => []),
    signaturesByNeighborhood(),
  ]);
  const byKey = new Map(counts.map((c) => [c.key, c.count]));
  const values = hoods.map((h) => publicCount(byKey.get(neighborhoodKey(h.name)) ?? 0));
  const breaks = supportBreaks(Math.max(0, ...values.map((v) => v ?? 0)));
  return {
    breaks,
    geojson: {
      type: "FeatureCollection" as const,
      features: hoods.map((h, i) => ({
        type: "Feature" as const,
        geometry: JSON.parse(h.geo) as unknown,
        properties: {
          name: h.name,
          count: values[i] ?? null,
          band: bandOf(values[i] ?? null, breaks),
        },
      })),
    },
  };
}

export async function hasNeighborhoodBoundaries() {
  const [r] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM neighborhoods WHERE boundary IS NOT NULL`.catch(() => [{ n: 0n }]);
  return Number(r?.n ?? 0) > 0;
}

export async function listPublishedUpdates(take = 5) {
  return prisma.rescueUpdate.findMany({
    where: { status: "APPROVED" },
    orderBy: { detectedAt: "desc" },
    take,
  });
}

/** A campanha está no ar para o público? (sem banco, segue o padrão: no ar). */
export async function campaignPublished() {
  const c = await getSetting("campaign", DEFAULT_CAMPAIGN).catch(() => DEFAULT_CAMPAIGN);
  return c.published !== false;
}

/**
 * Páginas públicas da campanha: com a campanha fora do ar, visitantes recebem 404 e a equipe
 * (quem modera) continua vendo, com um aviso. Confirmar, revogar e remover nunca são bloqueados.
 */
export async function requireCampaignVisible(): Promise<{ preview: boolean }> {
  if (await campaignPublished()) return { preview: false };
  const viewer = await getViewer().catch(() => null);
  if (viewer && hasPermission(viewer.roles, "moderation.review")) return { preview: true };
  notFound();
}
