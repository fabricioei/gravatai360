import "server-only";
import { cache } from "react";
import { prisma, type Prisma } from "@g360/database";
import {
  billReferences,
  computeActivityRanking,
  expandKind,
  informedJustification,
  isoDay,
  sameBillKind,
} from "@g360/shared";
import { getMunicipality } from "./data";

/**
 * Leitura pública de representantes e do processo legislativo.
 * Só aparece o que foi revisado e publicado; votos só aparecem quando o
 * representante E o projeto estão publicados. Dados DEMO nunca aparecem em produção.
 */
const notDemo: { origin?: { not: "DEMO" } } =
  process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" } } : {};

const publishedRep = { status: "PUBLISHED" as const, ...notDemo };
const publishedProject = { status: "PUBLISHED" as const, ...notDemo };

export type OfficeKey = "MAYOR" | "VICE_MAYOR" | "COUNCILOR";

export const listActiveByOffice = cache(async (offices: OfficeKey[]) => {
  const m = await getMunicipality();
  if (!m) return [];
  const reps = await prisma.representative.findMany({
    where: {
      municipalityId: m.id,
      ...publishedRep,
      terms: { some: { office: { in: offices }, isActive: true } },
    },
    include: {
      terms: {
        where: { office: { in: offices }, isActive: true },
        include: { party: true },
        orderBy: { startDate: "desc" },
        take: 1,
      },
      elections: { where: { office: { in: offices } }, orderBy: { year: "desc" }, take: 1 },
    },
    orderBy: { ballotName: "asc" },
  });
  return reps.map((r) => ({ ...r, term: r.terms[0]!, election: r.elections[0] ?? null }));
});

export const getRepresentativeProfile = cache(async (slug: string) => {
  const m = await getMunicipality();
  if (!m) return null;
  const rep = await prisma.representative.findFirst({
    where: { municipalityId: m.id, slug, ...publishedRep },
    include: {
      terms: { include: { party: true }, orderBy: { startDate: "desc" } },
      contacts: { orderBy: [{ isInstitutional: "desc" }, { channel: "asc" }] },
      elections: { orderBy: { year: "desc" } },
    },
  });
  if (!rep) return null;
  const [votesByChoice, authored, attendance, lastVote] = await Promise.all([
    prisma.legislativeVote.groupBy({
      by: ["choice"],
      where: { representativeId: rep.id, project: publishedProject },
      _count: { _all: true },
    }),
    prisma.legislativeProject.count({
      where: { ...publishedProject, authors: { some: { representativeId: rep.id } } },
    }),
    prisma.sessionAttendance.groupBy({
      by: ["present"],
      where: { representativeId: rep.id },
      _count: { _all: true },
    }),
    prisma.legislativeVote.findFirst({
      where: { representativeId: rep.id, project: publishedProject },
      orderBy: { votedAt: "desc" },
      select: { votedAt: true },
    }),
  ]);
  const present = attendance.find((a) => a.present)?._count._all ?? 0;
  const absent = attendance.find((a) => !a.present)?._count._all ?? 0;
  return {
    rep,
    stats: {
      votes: Object.fromEntries(votesByChoice.map((v) => [v.choice, v._count._all])) as Partial<
        Record<string, number>
      >,
      totalVotes: votesByChoice.reduce((s, v) => s + v._count._all, 0),
      authored,
      sessions: present + absent,
      present,
      lastVoteAt: lastVote?.votedAt ?? null,
    },
  };
});

export interface AttendanceSummary {
  sessions: number;
  present: number;
  /** Ausências com justificativa registrada pela Câmara. */
  justified: number;
  /** Ausências sem justificativa registrada na fonte. */
  unjustified: number;
  from: Date | null;
  to: Date | null;
}

function summarizeAttendance(
  rows: { present: boolean; justification: string | null; session: { date: Date } }[],
): AttendanceSummary {
  const s: AttendanceSummary = {
    sessions: rows.length,
    present: 0,
    justified: 0,
    unjustified: 0,
    from: null,
    to: null,
  };
  for (const r of rows) {
    if (r.present) s.present++;
    else if (r.justification) s.justified++;
    else s.unjustified++;
    if (!s.from || r.session.date < s.from) s.from = r.session.date;
    if (!s.to || r.session.date > s.to) s.to = r.session.date;
  }
  return s;
}

const attendanceSession = {
  select: { id: true, kind: true, number: true, date: true, sourceUrl: true },
} as const;

/** Presença do representante em cada sessão com lista de presença importada, da mais recente à mais antiga. */
export async function listRepresentativeAttendance(representativeId: string) {
  const [found, rep] = await Promise.all([
    prisma.sessionAttendance.findMany({
      where: { representativeId },
      select: { present: true, justification: true, session: attendanceSession },
      orderBy: { session: { date: "desc" } },
    }),
    prisma.representative.findUnique({ where: { id: representativeId }, select: { slug: true } }),
  ]);
  const rows = found.map((r) => withInformedJustification(r, rep?.slug));
  return { summary: summarizeAttendance(rows), rows };
}

/**
 * Ausência sem justificativa publicada pela Câmara, mas com justificativa informada ao portal
 * (@g360/shared INFORMED_ABSENCE_JUSTIFICATIONS): mostra o texto "informada". A justificativa oficial,
 * quando existe, sempre prevalece.
 */
function withInformedJustification<
  T extends { present: boolean; justification: string | null; session: { date: Date } },
>(row: T, slug: string | undefined): T {
  if (row.present || row.justification || !slug) return row;
  const informed = informedJustification(slug, row.session.date);
  return informed ? { ...row, justification: informed } : row;
}

/** Resumo de presença de vários representantes de uma vez (comparativo da página de vereadores). */
export async function getAttendanceSummaries(representativeIds: string[]) {
  const out = new Map<string, AttendanceSummary>();
  if (representativeIds.length === 0) return out;
  const [rows, reps] = await Promise.all([
    prisma.sessionAttendance.findMany({
      where: { representativeId: { in: representativeIds } },
      select: {
        representativeId: true,
        present: true,
        justification: true,
        session: { select: { date: true } },
      },
    }),
    prisma.representative.findMany({
      where: { id: { in: representativeIds } },
      select: { id: true, slug: true },
    }),
  ]);
  const slugById = new Map(reps.map((r) => [r.id, r.slug]));
  const byRep = new Map<string, typeof rows>();
  for (const found of rows) {
    const r = withInformedJustification(found, slugById.get(found.representativeId));
    byRep.set(r.representativeId, [...(byRep.get(r.representativeId) ?? []), r]);
  }
  for (const [id, list] of byRep) out.set(id, summarizeAttendance(list));
  return out;
}

export async function listRepresentativeVotes(
  representativeId: string,
  filter: { choice?: string; topic?: string; page: number },
) {
  const where: Prisma.LegislativeVoteWhereInput = {
    representativeId,
    project: {
      ...publishedProject,
      ...(filter.topic ? { topics: { has: filter.topic } } : {}),
    },
    ...(filter.choice ? { choice: filter.choice as never } : {}),
  };
  const take = 25;
  const [rows, total, topics] = await Promise.all([
    prisma.legislativeVote.findMany({
      where,
      include: {
        project: { select: { id: true, kind: true, number: true, year: true, summary: true } },
      },
      orderBy: { votedAt: "desc" },
      skip: (filter.page - 1) * take,
      take,
    }),
    prisma.legislativeVote.count({ where }),
    prisma.legislativeProject.findMany({
      where: { ...publishedProject, votes: { some: { representativeId } } },
      select: { topics: true },
    }),
  ]);
  return {
    rows,
    total,
    pages: Math.max(1, Math.ceil(total / take)),
    topics: [...new Set(topics.flatMap((t) => t.topics))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    ),
  };
}

export async function listAuthoredProjects(representativeId: string) {
  return prisma.legislativeProject.findMany({
    where: { ...publishedProject, authors: { some: { representativeId } } },
    orderBy: [{ year: "desc" }, { number: "desc" }],
    take: 20,
    select: { id: true, kind: true, number: true, year: true, summary: true, stage: true },
  });
}

export async function listProjects(filter: {
  q?: string;
  stage?: string;
  year?: number;
  topic?: string;
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1, years: [] as number[], topics: [] as string[] };
  const where: Prisma.LegislativeProjectWhereInput = {
    municipalityId: m.id,
    ...publishedProject,
    ...(filter.stage ? { stage: filter.stage as never } : {}),
    ...(filter.year ? { year: filter.year } : {}),
    ...(filter.topic ? { topics: { has: filter.topic } } : {}),
    ...(filter.q
      ? {
          OR: [
            { summary: { contains: filter.q, mode: "insensitive" } },
            { kind: { contains: filter.q, mode: "insensitive" } },
            { authors: { some: { authorName: { contains: filter.q, mode: "insensitive" } } } },
            ...(/^\d+$/.test(filter.q) ? [{ number: Number(filter.q) }] : []),
          ],
        }
      : {}),
  };
  const take = 20;
  const [rows, total, facets] = await Promise.all([
    prisma.legislativeProject.findMany({
      where,
      include: { authors: { select: { authorName: true } } },
      orderBy: [{ year: "desc" }, { number: "desc" }],
      skip: (filter.page - 1) * take,
      take,
    }),
    prisma.legislativeProject.count({ where }),
    prisma.legislativeProject.findMany({
      where: { municipalityId: m.id, ...publishedProject },
      select: { year: true, topics: true },
    }),
  ]);
  return {
    rows,
    total,
    pages: Math.max(1, Math.ceil(total / take)),
    years: [...new Set(facets.map((f) => f.year))].sort((a, b) => b - a),
    topics: [...new Set(facets.flatMap((f) => f.topics))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    ),
  };
}

/** Mandatos de vereador com partido, do mais recente ao mais antigo (para achar o partido na data). */
const termWithParty = {
  where: { office: "COUNCILOR" as const },
  select: {
    startDate: true,
    endDate: true,
    party: { select: { acronym: true, name: true } },
  },
  orderBy: { startDate: "desc" as const },
};

/** Partido do vereador numa data: o mandato que cobre a data, ou o mais recente. */
export function partyAt(
  terms: { startDate: Date; endDate: Date | null; party: { acronym: string } | null }[],
  at: Date = new Date(),
) {
  const t =
    terms.find((x) => x.startDate <= at && (!x.endDate || x.endDate >= at)) ?? terms[0] ?? null;
  return t?.party?.acronym ?? null;
}

export const getProject = cache(async (id: string) => {
  const m = await getMunicipality();
  if (!m) return null;
  return prisma.legislativeProject.findFirst({
    where: { id, municipalityId: m.id, ...publishedProject },
    include: {
      authors: {
        include: {
          representative: {
            select: {
              slug: true,
              status: true,
              ballotName: true,
              photoUrl: true,
              terms: termWithParty,
            },
          },
        },
      },
      documents: { orderBy: [{ date: "asc" }, { title: "asc" }] },
      votes: {
        where: { representative: publishedRep },
        include: {
          representative: {
            select: { slug: true, ballotName: true, photoUrl: true, terms: termWithParty },
          },
          session: {
            select: { kind: true, number: true, date: true, minutesUrl: true, sourceUrl: true },
          },
        },
        orderBy: [{ votedAt: "asc" }, { roundLabel: "asc" }],
      },
      law: {
        select: {
          kind: true,
          number: true,
          year: true,
          officialUrl: true,
          status: true,
          sanctionedAt: true,
          publishedAt: true,
        },
      },
    },
  });
});

/**
 * Projetos publicados citados no tipo ou na ementa (ex.: o requerimento que pede a votação do
 * "Projeto de Lei Complementar nº 06/2026"). Liga só quando o número e o ano batem com um único projeto
 * publicado; na dúvida, não liga.
 */
export async function getReferencedProjects(p: { id: string; kind: string; summary: string }) {
  const refs = billReferences(p.kind, p.summary);
  if (!refs.length) return [];
  const m = await getMunicipality();
  if (!m) return [];
  const rows = await prisma.legislativeProject.findMany({
    where: {
      municipalityId: m.id,
      ...publishedProject,
      id: { not: p.id },
      OR: refs.map((r) => ({ number: r.number, year: r.year })),
    },
    select: { id: true, kind: true, number: true, year: true, summary: true, stage: true },
  });
  const out: typeof rows = [];
  for (const r of refs) {
    const same = rows.filter((x) => x.number === r.number && x.year === r.year);
    const exact = same.filter((x) => sameBillKind(x.kind, r.kind));
    // "Projeto de Lei nº 89/2026" pode ser o "Projeto de Lei do Executivo 89/2026".
    const loose = sameBillKind(r.kind, "Projeto de Lei")
      ? same.filter((x) => /^projeto de lei/i.test(expandKind(x.kind)))
      : [];
    const hit =
      exact.length === 1 ? exact[0] : exact.length === 0 && loose.length === 1 ? loose[0] : null;
    if (hit && !out.some((o) => o.id === hit.id)) out.push(hit);
  }
  return out;
}

/**
 * Matérias relacionadas: as citadas por esta (citedHere) e as que citam esta (ex.: emendas,
 * requerimentos de votação, pedidos de informação sobre o projeto).
 */
export async function getRelatedProjects(p: {
  id: string;
  kind: string;
  number: number;
  year: number;
  summary: string;
}) {
  const cited = (await getReferencedProjects(p)).map((r) => ({ ...r, citedHere: true }));
  const m = await getMunicipality();
  if (!m) return cited;
  const candidates = await prisma.legislativeProject.findMany({
    where: {
      municipalityId: m.id,
      ...publishedProject,
      id: { notIn: [p.id, ...cited.map((c) => c.id)] },
      OR: [
        { summary: { contains: `${p.number}/${p.year}` } },
        { kind: { contains: `${p.number}/${p.year}` } },
      ],
    },
    select: { id: true, kind: true, number: true, year: true, summary: true, stage: true },
    orderBy: [{ year: "desc" }, { number: "desc" }],
    take: 40,
  });
  const citing = candidates.filter((c) =>
    billReferences(c.kind, c.summary).some(
      (r) =>
        r.number === p.number &&
        r.year === p.year &&
        (sameBillKind(r.kind, p.kind) ||
          (sameBillKind(r.kind, "Projeto de Lei") && /^projeto de lei/i.test(expandKind(p.kind)))),
    ),
  );
  return [...cited, ...citing.map((c) => ({ ...c, citedHere: false }))];
}

export async function isFollowing(
  userId: string | undefined,
  targetType: "REPRESENTATIVE" | "BILL",
  targetId: string,
) {
  if (!userId) return false;
  const row = await prisma.follow.findUnique({
    where: { userId_targetType_targetId: { userId, targetType, targetId } },
  });
  return Boolean(row);
}

/** Slugs e ids publicados para o sitemap. */
export async function listPublishedForSitemap() {
  const m = await getMunicipality();
  if (!m) return { reps: [], projects: [] };
  const [reps, projects] = await Promise.all([
    prisma.representative.findMany({
      where: { municipalityId: m.id, ...publishedRep },
      select: { slug: true, updatedAt: true },
    }),
    prisma.legislativeProject.findMany({
      where: { municipalityId: m.id, ...publishedProject },
      select: { id: true, updatedAt: true },
    }),
  ]);
  return { reps, projects };
}

/** Itens acompanhados pelo usuário (apenas os ainda publicados). */
export async function listFollows(userId: string) {
  const rows = await prisma.follow.findMany({
    where: { userId, targetType: { in: ["REPRESENTATIVE", "BILL"] } },
    orderBy: { createdAt: "desc" },
  });
  const repIds = rows.filter((r) => r.targetType === "REPRESENTATIVE").map((r) => r.targetId);
  const billIds = rows.filter((r) => r.targetType === "BILL").map((r) => r.targetId);
  const [reps, bills] = await Promise.all([
    prisma.representative.findMany({
      where: { id: { in: repIds }, ...publishedRep },
      select: { id: true, slug: true, ballotName: true },
    }),
    prisma.legislativeProject.findMany({
      where: { id: { in: billIds }, ...publishedProject },
      select: { id: true, kind: true, number: true, year: true },
    }),
  ]);
  const repMap = new Map(reps.map((r) => [r.id, r]));
  const billMap = new Map(bills.map((b) => [b.id, b]));
  return rows.flatMap((f) => {
    if (f.targetType === "REPRESENTATIVE") {
      const r = repMap.get(f.targetId);
      return r
        ? [{ href: `/representantes/${r.slug}`, label: r.ballotName, kind: "Representante" }]
        : [];
    }
    const b = billMap.get(f.targetId);
    return b
      ? [
          {
            href: `/projetos-de-lei/${b.id}`,
            label: `${b.kind} ${b.number}/${b.year}`,
            kind: "Projeto",
          },
        ]
      : [];
  });
}

const publishedAct = { status: "PUBLISHED" as const, ...notDemo };
export const LEGISLATION_PAGE_SIZE = 20;

/** Filtro de situação na listagem: usa a situação publicada pelo portal oficial de legislação. */
export type ValidityFilter = "vigentes" | "revogadas" | "outras";
export const VALIDITY_FILTERS: { value: ValidityFilter; label: string }[] = [
  { value: "vigentes", label: "Em vigor" },
  { value: "revogadas", label: "Revogadas" },
  { value: "outras", label: "Outras situações" },
];

function validityWhere(v: ValidityFilter | undefined) {
  if (v === "vigentes") return { sourceStatus: { startsWith: "EM VIGOR" } };
  if (v === "revogadas") return { sourceStatus: { startsWith: "REVOGAD" } };
  if (v === "outras") {
    return {
      OR: [
        { sourceStatus: { startsWith: "VIGÊNCIA ESGOTADA" } },
        { sourceStatus: { startsWith: "SEM EFEITO" } },
        { sourceStatus: { startsWith: "INCONSTITUCIONAL" } },
      ],
    };
  }
  return {};
}

/** Leis publicadas no portal, com filtros de texto, ano, espécie e situação. */
export async function listLaws(filter: {
  q?: string;
  year?: number;
  kind?: string;
  validity?: ValidityFilter;
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1, years: [] as number[], kinds: [] as string[] };
  const where: Prisma.LawWhereInput = {
    municipalityId: m.id,
    ...publishedAct,
    ...(filter.year ? { year: filter.year } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
    AND: [
      validityWhere(filter.validity),
      filter.q
        ? {
            OR: [
              { summary: { contains: filter.q, mode: "insensitive" } },
              ...(/^[\d.]+$/.test(filter.q)
                ? [{ number: Number(filter.q.replace(/\./g, "")) || -1 }]
                : []),
            ],
          }
        : {},
    ],
  };
  const take = LEGISLATION_PAGE_SIZE;
  const [rows, total, facets] = await Promise.all([
    prisma.law.findMany({
      where,
      include: {
        project: {
          select: { id: true, kind: true, number: true, year: true, status: true, origin: true },
        },
      },
      orderBy: [
        { year: "desc" },
        { sanctionedAt: { sort: "desc", nulls: "last" } },
        { number: "desc" },
      ],
      skip: (filter.page - 1) * take,
      take,
    }),
    prisma.law.count({ where }),
    // Só os pares distintos (milhares de leis vindas do portal oficial).
    prisma.law.findMany({
      where: { municipalityId: m.id, ...publishedAct },
      distinct: ["year", "kind"],
      select: { year: true, kind: true },
    }),
  ]);
  return {
    // O projeto de origem só é ligado se também estiver publicado.
    rows: rows.map((r) => ({
      ...r,
      project:
        r.project &&
        r.project.status === "PUBLISHED" &&
        (process.env.NODE_ENV !== "production" || r.project.origin !== "DEMO")
          ? r.project
          : null,
    })),
    total,
    pages: Math.max(1, Math.ceil(total / take)),
    years: [...new Set(facets.map((f) => f.year))].sort((a, b) => b - a),
    kinds: [...new Set(facets.map((f) => f.kind))].sort((a, b) => a.localeCompare(b, "pt-BR")),
  };
}

/** Decretos publicados no portal. */
export async function listDecrees(filter: {
  q?: string;
  year?: number;
  validity?: ValidityFilter;
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1, years: [] as number[] };
  const where: Prisma.DecreeWhereInput = {
    municipalityId: m.id,
    ...publishedAct,
    ...(filter.year ? { year: filter.year } : {}),
    AND: [
      validityWhere(filter.validity),
      filter.q
        ? {
            OR: [
              { summary: { contains: filter.q, mode: "insensitive" } },
              { number: { contains: filter.q, mode: "insensitive" } },
              ...(/^\d{4,}$/.test(filter.q)
                ? [{ number: filter.q.replace(/\B(?=(\d{3})+(?!\d))/g, ".") }]
                : []),
            ],
          }
        : {},
    ],
  };
  const take = LEGISLATION_PAGE_SIZE;
  const [rows, total, facets] = await Promise.all([
    prisma.decree.findMany({
      where,
      orderBy: [
        { year: "desc" },
        { signedAt: { sort: "desc", nulls: "last" } },
        { publishedAt: { sort: "desc", nulls: "last" } },
        { number: "desc" },
      ],
      skip: (filter.page - 1) * take,
      take,
    }),
    prisma.decree.count({ where }),
    prisma.decree.findMany({
      where: { municipalityId: m.id, ...publishedAct },
      distinct: ["year"],
      select: { year: true },
    }),
  ]);
  return {
    rows,
    total,
    pages: Math.max(1, Math.ceil(total / take)),
    years: [...new Set(facets.map((f) => f.year))].sort((a, b) => b - a),
  };
}

/** Resumo da área de política: quantidades e itens mais recentes, tudo publicado. */
export async function getPoliticsOverview() {
  const m = await getMunicipality();
  if (!m) return null;
  const [councilors, projects, projectCount, laws, lawCount, decreeCount, votes] =
    await Promise.all([
      prisma.representative.count({
        where: {
          municipalityId: m.id,
          ...publishedRep,
          terms: { some: { office: "COUNCILOR", isActive: true } },
        },
      }),
      prisma.legislativeProject.findMany({
        where: { municipalityId: m.id, ...publishedProject },
        orderBy: [{ updatedAt: "desc" }],
        take: 5,
        select: { id: true, kind: true, number: true, year: true, summary: true, stage: true },
      }),
      prisma.legislativeProject.count({ where: { municipalityId: m.id, ...publishedProject } }),
      prisma.law.findMany({
        where: { municipalityId: m.id, ...publishedAct },
        orderBy: [
          { sanctionedAt: { sort: "desc", nulls: "last" } },
          { year: "desc" },
          { number: "desc" },
        ],
        take: 5,
        select: {
          id: true,
          kind: true,
          number: true,
          year: true,
          summary: true,
          officialUrl: true,
          effectiveFrom: true,
          revokedAt: true,
          sourceStatus: true,
        },
      }),
      prisma.law.count({ where: { municipalityId: m.id, ...publishedAct } }),
      prisma.decree.count({ where: { municipalityId: m.id, ...publishedAct } }),
      prisma.legislativeVote.findMany({
        where: {
          project: { municipalityId: m.id, ...publishedProject },
          representative: publishedRep,
        },
        distinct: ["projectId", "votedAt", "roundLabel"],
        orderBy: { votedAt: "desc" },
        take: 5,
        select: {
          votedAt: true,
          roundLabel: true,
          result: true,
          sourceUrl: true,
          project: { select: { id: true, kind: true, number: true, year: true, summary: true } },
        },
      }),
    ]);
  return { councilors, projects, projectCount, laws, lawCount, decreeCount, votes };
}

/** Opiniões dos moradores numa matéria (só totais) e a posição de quem está vendo. */
export async function getBillOpinions(projectId: string, userId?: string) {
  const [rows, mine] = await Promise.all([
    prisma.billOpinion.groupBy({
      by: ["option"],
      where: { projectId },
      _count: { _all: true },
    }),
    userId
      ? prisma.billOpinion.findUnique({ where: { projectId_userId: { projectId, userId } } })
      : null,
  ]);
  const count = (o: string) => rows.find((r) => r.option === o)?._count._all ?? 0;
  return {
    FAVOR: count("FAVOR"),
    AGAINST: count("AGAINST"),
    NEED_INFO: count("NEED_INFO"),
    total: rows.reduce((a, r) => a + r._count._all, 0),
    mine: (mine?.option ?? null) as "FAVOR" | "AGAINST" | "NEED_INFO" | null,
  };
}

/**
 * Votação nominal mais recente de uma matéria publicada, com todos os votos dela (para o placar da
 * página inicial). null quando não há nenhuma votação publicada.
 */
export async function getLatestVote() {
  const m = await getMunicipality();
  if (!m) return null;
  const last = await prisma.legislativeVote.findFirst({
    where: { project: { municipalityId: m.id, ...publishedProject }, representative: publishedRep },
    orderBy: { votedAt: "desc" },
    select: {
      projectId: true,
      votedAt: true,
      roundLabel: true,
      result: true,
      project: { select: { id: true, kind: true, number: true, year: true, summary: true } },
    },
  });
  if (!last) return null;
  const votes = await prisma.legislativeVote.findMany({
    where: {
      projectId: last.projectId,
      votedAt: last.votedAt,
      roundLabel: last.roundLabel,
      representative: publishedRep,
    },
    select: { choice: true },
  });
  return { ...last, choices: votes.map((v) => v.choice) };
}

/**
 * Ranking de atividade dos vereadores em exercício, com a mesma régua para todos (ver @g360/shared/atividade).
 * Usa só o que está publicado: sessões importadas, listas de presença, votos nominais em projetos
 * publicados e proposições publicadas com autoria do vereador.
 */
export const getActivityRanking = cache(async () => {
  const m = await getMunicipality();
  if (!m) return null;
  const reps = await listActiveByOffice(["COUNCILOR"]);
  if (reps.length === 0) return null;
  const ids = reps.map((r) => r.id);
  const [sessions, attendance, votes, authored] = await Promise.all([
    prisma.legislativeSession.findMany({
      where: { municipalityId: m.id },
      select: {
        id: true,
        date: true,
        kind: true,
        number: true,
        sourceUrl: true,
        _count: { select: { attendances: true } },
      },
      orderBy: { date: "desc" },
    }),
    prisma.sessionAttendance.findMany({
      where: { representativeId: { in: ids } },
      select: {
        sessionId: true,
        representativeId: true,
        present: true,
        justification: true,
        session: { select: { date: true } },
      },
    }),
    prisma.legislativeVote.findMany({
      where: { project: { municipalityId: m.id, ...publishedProject } },
      select: {
        projectId: true,
        sessionId: true,
        roundLabel: true,
        votedAt: true,
        representativeId: true,
        choice: true,
      },
    }),
    prisma.legislativeProjectAuthor.findMany({
      where: { representativeId: { in: ids }, project: publishedProject },
      select: {
        representativeId: true,
        project: {
          select: {
            kind: true,
            year: true,
            filedAt: true,
            votes: { select: { votedAt: true }, orderBy: { votedAt: "asc" }, take: 1 },
          },
        },
      },
    }),
  ]);
  if (sessions.length === 0) return null;
  const ballotKey = (v: (typeof votes)[number]) =>
    `${v.projectId}|${v.sessionId ?? isoDay(v.votedAt)}|${v.roundLabel}`;
  const ballots = new Map<string, { date: Date; sessionId: string | null }>();
  for (const v of votes) ballots.set(ballotKey(v), { date: v.votedAt, sessionId: v.sessionId });
  const slugById = new Map(reps.map((r) => [r.id, r.slug]));
  const ranking = computeActivityRanking({
    people: reps.map((r) => ({
      id: r.id,
      slug: r.slug,
      termStart: r.term.startDate,
      termEnd: r.term.endDate,
    })),
    sessions: sessions.map((s) => ({
      id: s.id,
      date: s.date,
      hasAttendance: s._count.attendances > 0,
    })),
    attendance: attendance.map((a) => ({
      sessionId: a.sessionId,
      representativeId: a.representativeId,
      present: a.present,
      justified:
        !a.present &&
        !!withInformedJustification(a, slugById.get(a.representativeId)).justification,
    })),
    ballots: [...ballots].map(([key, b]) => ({ key, ...b })),
    votes: votes.map((v) => ({
      ballotKey: ballotKey(v),
      representativeId: v.representativeId,
      choice: v.choice,
    })),
    authored: authored.map((a) => ({
      representativeId: a.representativeId!,
      kind: a.project.kind,
      year: a.project.year,
      date: a.project.filedAt ?? a.project.votes[0]?.votedAt ?? null,
    })),
  });
  const repById = new Map(reps.map((r) => [r.id, r]));
  return {
    ...ranking,
    rows: ranking.rows.map((row) => ({ ...row, rep: repById.get(row.id)! })),
    unlistedReps: ranking.unlisted.map((u) => repById.get(u.id)!),
    sessions: sessions.map((s) => ({
      id: s.id,
      date: s.date,
      kind: s.kind,
      number: s.number,
      sourceUrl: s.sourceUrl,
      hasAttendance: s._count.attendances > 0,
    })),
  };
});
export type ActivityRankingData = NonNullable<Awaited<ReturnType<typeof getActivityRanking>>>;
