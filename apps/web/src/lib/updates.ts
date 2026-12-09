import "server-only";
import { prisma } from "@g360/database";
import { MODALITY_LABEL } from "@g360/shared";
import { getMunicipality } from "./data";

/**
 * Central de atualizações: linha do tempo montada SÓ com registros já publicados no portal
 * (mesmas regras das páginas de origem); cada item leva à página interna e à fonte oficial.
 * Registros DEMO nunca aparecem em produção.
 *
 * "Acontece em Gravataí" são notas enviadas pelo OpenBot e publicadas só depois de revisão humana
 * (/admin/openbot): texto próprio, com link para a matéria ou o documento original.
 */
export type UpdateCategory = "cidade" | "legislacao" | "compras" | "financas";
export const UPDATE_CATEGORY: Record<UpdateCategory, string> = {
  cidade: "Acontece em Gravataí",
  legislacao: "Leis e Câmara",
  compras: "Licitações e contratos",
  financas: "Contas públicas",
};

export interface UpdateItem {
  key: string;
  category: UpdateCategory;
  kind: string;
  date: Date;
  /** "dia" = data do ato na fonte; "coleta" = quando o portal obteve o relatório. */
  dateMeaning: "ato" | "coleta";
  title: string;
  summary?: string;
  href: string;
  sourceUrl: string;
  /** Rótulo do link da fonte (padrão: "Fonte oficial"). */
  sourceLabel?: string;
  /** Âncora do item na central (notas do "Acontece em Gravataí"). */
  anchor?: string;
  /** Texto escrito com apoio de IA e revisado pela equipe. */
  aiAssisted?: boolean;
}

const notDemo: { origin?: { not: "DEMO" } } =
  process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" } } : {};
const published = { status: "PUBLISHED" as const, ...notDemo };
const visibleProcurement = {
  editorial: { in: ["VALIDATED" as const, "PUBLISHED" as const, "CORRECTED" as const] },
  ...notDemo,
};

const PER_TYPE = 30;

export async function listUpdates(category?: UpdateCategory, limit = 50): Promise<UpdateItem[]> {
  const m = await getMunicipality();
  if (!m) return [];
  const want = (c: UpdateCategory) => !category || category === c;
  const none = Promise.resolve([] as never[]);
  const mid = m.id;

  const [notes, laws, decrees, projects, votes, procurements, contracts, fiscal] =
    await Promise.all([
      want("cidade")
        ? prisma.newsArticle.findMany({
            where: { municipalityId: mid, status: "PUBLISHED" },
            orderBy: { publishedAt: "desc" },
            take: PER_TYPE,
          })
        : none,
      want("legislacao")
        ? // Data do ato: publicação quando informada; senão, a data da lei (portal oficial de legislação).
          prisma.law.findMany({
            where: {
              municipalityId: mid,
              ...published,
              OR: [{ publishedAt: { not: null } }, { sanctionedAt: { not: null } }],
            },
            orderBy: [
              { sanctionedAt: { sort: "desc", nulls: "last" } },
              { publishedAt: { sort: "desc", nulls: "last" } },
            ],
            take: PER_TYPE,
          })
        : none,
      want("legislacao")
        ? prisma.decree.findMany({
            where: {
              municipalityId: mid,
              ...published,
              OR: [{ publishedAt: { not: null } }, { signedAt: { not: null } }],
            },
            orderBy: [
              { signedAt: { sort: "desc", nulls: "last" } },
              { publishedAt: { sort: "desc", nulls: "last" } },
            ],
            take: PER_TYPE,
          })
        : none,
      want("legislacao")
        ? prisma.legislativeProject.findMany({
            where: { municipalityId: mid, ...published, filedAt: { not: null } },
            orderBy: { filedAt: "desc" },
            take: PER_TYPE,
            select: {
              id: true,
              kind: true,
              number: true,
              year: true,
              summary: true,
              filedAt: true,
              sourceUrl: true,
            },
          })
        : none,
      want("legislacao")
        ? prisma.legislativeVote.findMany({
            where: {
              project: { municipalityId: mid, ...published },
              representative: published,
            },
            distinct: ["projectId", "votedAt", "roundLabel"],
            orderBy: { votedAt: "desc" },
            take: PER_TYPE,
            select: {
              votedAt: true,
              roundLabel: true,
              result: true,
              sourceUrl: true,
              project: {
                select: { id: true, kind: true, number: true, year: true, summary: true },
              },
            },
          })
        : none,
      want("compras")
        ? prisma.procurement.findMany({
            where: {
              municipalityId: mid,
              ...visibleProcurement,
              duplicateOfId: null,
              publishedAt: { not: null },
            },
            orderBy: { publishedAt: "desc" },
            take: PER_TYPE,
            select: {
              id: true,
              modality: true,
              processNumber: true,
              object: true,
              publishedAt: true,
              sourceUrl: true,
            },
          })
        : none,
      want("compras")
        ? prisma.contract.findMany({
            where: { municipalityId: mid, ...visibleProcurement, signedAt: { not: null } },
            orderBy: { signedAt: "desc" },
            take: PER_TYPE,
            select: { id: true, number: true, object: true, signedAt: true, sourceUrl: true },
          })
        : none,
      want("financas")
        ? prisma.sourceDocument.findMany({
            where: {
              municipalityId: mid,
              source: { slug: "siconfi" },
              status: { not: "ARCHIVED" },
              ...notDemo,
              OR: [
                { externalId: { startsWith: "rreo:", endsWith: ":RREO-Anexo 01" } },
                { externalId: { startsWith: "rgf:", endsWith: ":RGF-Anexo 01" } },
              ],
            },
            orderBy: { collectedAt: "desc" },
            take: PER_TYPE,
            select: { externalId: true, url: true, collectedAt: true, rawData: true },
          })
        : none,
    ]);

  const items: UpdateItem[] = [];
  for (const n of notes)
    items.push({
      key: `note:${n.id}`,
      category: "cidade",
      kind:
        n.kind === "official_document"
          ? "Acontece em Gravataí · ato oficial"
          : "Acontece em Gravataí",
      date: n.publishedAt,
      dateMeaning: "ato",
      title: n.title,
      summary: n.summary,
      href: `/noticias?tipo=cidade#nota-${n.slug}`,
      sourceUrl: n.sourceUrl,
      sourceLabel: `Fonte: ${n.sourceName}`,
      anchor: `nota-${n.slug}`,
      aiAssisted: n.aiGenerated,
    });
  for (const l of laws)
    items.push({
      key: `law:${l.id}`,
      category: "legislacao",
      kind: "Lei publicada",
      date: (l.publishedAt ?? l.sanctionedAt)!,
      dateMeaning: "ato",
      title: `${l.kind} nº ${l.number}/${l.year}`,
      summary: l.summary,
      href: "/legislacao",
      sourceUrl: l.officialUrl,
    });
  for (const d of decrees)
    items.push({
      key: `decree:${d.id}`,
      category: "legislacao",
      kind: "Decreto publicado",
      date: (d.publishedAt ?? d.signedAt)!,
      dateMeaning: "ato",
      title: `Decreto nº ${d.number}/${d.year}`,
      summary: d.summary,
      href: "/legislacao?tipo=decretos",
      sourceUrl: d.officialUrl,
    });
  for (const p of projects)
    items.push({
      key: `project:${p.id}`,
      category: "legislacao",
      kind: "Projeto apresentado",
      date: p.filedAt!,
      dateMeaning: "ato",
      title: `${p.kind} ${p.number}/${p.year}`,
      summary: p.summary,
      href: `/projetos-de-lei/${p.id}`,
      sourceUrl: p.sourceUrl,
    });
  for (const v of votes)
    items.push({
      key: `vote:${v.project.id}:${v.votedAt.toISOString()}:${v.roundLabel}`,
      category: "legislacao",
      kind: "Votação na Câmara",
      date: v.votedAt,
      dateMeaning: "ato",
      title: `${v.project.kind} ${v.project.number}/${v.project.year}${
        v.roundLabel ? ` · ${v.roundLabel}` : ""
      }${v.result ? ` · ${v.result}` : ""}`,
      summary: v.project.summary,
      href: `/projetos-de-lei/${v.project.id}#votacoes`,
      sourceUrl: v.sourceUrl,
    });
  for (const p of procurements)
    items.push({
      key: `proc:${p.id}`,
      category: "compras",
      kind: `Licitação publicada · ${MODALITY_LABEL[p.modality] ?? p.modality}`,
      date: p.publishedAt!,
      dateMeaning: "ato",
      title: p.processNumber ? `Processo ${p.processNumber}` : "Contratação pública",
      summary: p.object,
      href: `/licitacoes/${p.id}`,
      sourceUrl: p.sourceUrl,
    });
  for (const c of contracts)
    items.push({
      key: `contract:${c.id}`,
      category: "compras",
      kind: "Contrato assinado",
      date: c.signedAt!,
      dateMeaning: "ato",
      title: `Contrato ${c.number}`,
      summary: c.object,
      href: `/contratos/${c.id}`,
      sourceUrl: c.sourceUrl,
    });
  // Cada relatório chega em vários anexos (um registro por anexo); na linha do tempo vale um item por período.
  const seenPeriods = new Set<string>();
  for (const f of fiscal) {
    const rreo = /^rreo:(\d{4}):(\d):/.exec(f.externalId);
    const rgf = /^rgf:(\d{4}):(\d):/.exec(f.externalId);
    const period = (rreo ?? rgf)?.[0];
    if (period) {
      if (seenPeriods.has(period)) continue;
      seenPeriods.add(period);
    }
    if (rreo) {
      items.push({
        key: `fiscal:${f.externalId}`,
        category: "financas",
        kind: "Relatório fiscal (RREO)",
        date: f.collectedAt,
        dateMeaning: "coleta",
        title: `Execução orçamentária · ${rreo[2]}º bimestre de ${rreo[1]}`,
        summary: "Receitas previstas e arrecadadas; despesas por função.",
        href: `/transparencia/receitas?periodo=${rreo[1]}-${rreo[2]}`,
        sourceUrl: f.url,
      });
    } else if (rgf) {
      const rows = (f.rawData as { rows?: { periodicidade?: string }[] } | null)?.rows ?? [];
      const unit = rows[0]?.periodicidade === "S" ? "semestre" : "quadrimestre";
      items.push({
        key: `fiscal:${f.externalId}`,
        category: "financas",
        kind: "Relatório fiscal (RGF)",
        date: f.collectedAt,
        dateMeaning: "coleta",
        title: `Gestão fiscal · ${rgf[2]}º ${unit} de ${rgf[1]}`,
        summary: "Despesa com pessoal e dívida consolidada frente aos limites da LRF.",
        href: `/transparencia/servidores?periodo=${rgf[1]}-${rgf[2]}`,
        sourceUrl: f.url,
      });
    }
  }
  return items.sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, limit);
}
