import {
  contentHash,
  representativeSlug,
  slugify,
  type ImportIssue,
  type LegislativeImport,
} from "@g360/shared";
import type { Prisma, PrismaClient } from "./generated/prisma/client";

/**
 * Importação manual auditável de dados legislativos (formato g360.legislativo/v1).
 *
 * Regras:
 *  - Idempotente: reenviar o mesmo arquivo não cria duplicatas (chaves naturais).
 *  - Aditiva: o que não está no arquivo não é apagado (remoções são feitas no painel).
 *  - Nada é publicado automaticamente: registros novos entram "Aguardando revisão humana";
 *    representante ou projeto já publicado que sofre alteração volta para revisão.
 *  - Simulação (dryRun) executa exatamente o mesmo caminho dentro de uma transação
 *    e desfaz tudo no final, para o relatório refletir o que realmente aconteceria.
 */

export const MANUAL_IMPORT_SOURCE_SLUG = "importacao-manual-legislativo";

export interface EntityCount {
  created: number;
  updated: number;
  unchanged: number;
}
const ENTITIES = [
  "parties",
  "representatives",
  "terms",
  "contacts",
  "elections",
  "projects",
  "authors",
  "documents",
  "sessions",
  "attendance",
  "votes",
  "laws",
  "decrees",
] as const;
export type ImportEntity = (typeof ENTITIES)[number];

export interface LegislativeImportResult {
  ok: boolean;
  dryRun: boolean;
  fileHash: string;
  issues: ImportIssue[];
  counts: Record<ImportEntity, EntityCount>;
  /** Registros publicados que voltaram para revisão por terem sido alterados. */
  backToReview: {
    type: "representative" | "project" | "law" | "decree";
    id: string;
    label: string;
  }[];
}

class Rollback extends Error {}

/** Data sem hora vira meio-dia em Brasília, para não "voltar um dia" ao formatar no fuso local. */
export function toInstant(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-03:00`) : new Date(value);
}
const toDay = (value: string) => new Date(`${value}T00:00:00Z`);

type Comparable = string | number | boolean | null | undefined | Date | string[];
function norm(v: Comparable): unknown {
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return v.getTime();
  if (Array.isArray(v)) return JSON.stringify(v);
  return v;
}
function changed(existing: Record<string, unknown>, incoming: Record<string, Comparable>) {
  return Object.keys(incoming).some((k) => norm(existing[k] as Comparable) !== norm(incoming[k]));
}

export async function runLegislativeImport(
  db: PrismaClient,
  opts: {
    municipalityId: string;
    data: LegislativeImport;
    dryRun: boolean;
    actorId: string | null;
  },
): Promise<LegislativeImportResult> {
  const { data, municipalityId } = opts;
  const result: LegislativeImportResult = {
    ok: true,
    dryRun: opts.dryRun,
    fileHash: contentHash(data),
    issues: [],
    counts: Object.fromEntries(
      ENTITIES.map((e) => [e, { created: 0, updated: 0, unchanged: 0 }]),
    ) as Record<ImportEntity, EntityCount>,
    backToReview: [],
  };
  const count = (e: ImportEntity, kind: keyof EntityCount) => (result.counts[e][kind] += 1);
  const issue = (path: string, message: string) => result.issues.push({ path, message });

  try {
    await db.$transaction(
      async (tx) => {
        // ---------------------------------------------------------------- partidos
        const partyIds = new Map<string, string>();
        for (const p of await tx.politicalParty.findMany())
          partyIds.set(p.acronym.toUpperCase(), p.id);
        for (const p of data.parties) {
          const acronym = p.acronym.toUpperCase();
          const existing = await tx.politicalParty.findUnique({ where: { acronym } });
          const fields = { name: p.name, tseNumber: p.tseNumber ?? null };
          if (!existing) {
            const row = await tx.politicalParty.create({ data: { acronym, ...fields } });
            partyIds.set(acronym, row.id);
            count("parties", "created");
          } else if (changed(existing, fields)) {
            await tx.politicalParty.update({ where: { id: existing.id }, data: fields });
            count("parties", "updated");
          } else count("parties", "unchanged");
        }

        // --------------------------------------------------------- representantes
        const sendBack = async (
          type: "representative" | "project",
          row: { id: string; status: string },
          label: string,
        ) => {
          if (row.status !== "PUBLISHED") return;
          if (result.backToReview.some((b) => b.id === row.id)) return;
          if (type === "representative")
            await tx.representative.update({
              where: { id: row.id },
              data: { status: "AWAITING_REVIEW" },
            });
          else
            await tx.legislativeProject.update({
              where: { id: row.id },
              data: { status: "AWAITING_REVIEW" },
            });
          result.backToReview.push({ type, id: row.id, label });
        };

        for (const [i, r] of data.representatives.entries()) {
          const slug = representativeSlug(r);
          const fields = {
            fullName: r.fullName,
            ballotName: r.ballotName,
            // Foto e biografia só mudam quando o arquivo traz o campo: um arquivo só com os eleitos
            // não apaga a foto oficial (pnpm tse:fotos) nem a biografia já gravadas.
            ...(r.photoUrl
              ? { photoUrl: r.photoUrl, photoSourceUrl: r.photoSourceUrl ?? null }
              : {}),
            ...(r.bio ? { bio: r.bio, bioSourceUrl: r.bioSourceUrl ?? null } : {}),
          };
          let rep = await tx.representative.findUnique({
            where: { municipalityId_slug: { municipalityId, slug } },
          });
          let touched = false;
          if (!rep) {
            rep = await tx.representative.create({
              data: {
                municipalityId,
                slug,
                ...fields,
                status: "AWAITING_REVIEW",
                origin: "MANUAL_IMPORT",
              },
            });
            count("representatives", "created");
          } else if (changed(rep, fields)) {
            await tx.representative.update({ where: { id: rep.id }, data: fields });
            count("representatives", "updated");
            touched = true;
          } else count("representatives", "unchanged");

          for (const [j, t] of r.terms.entries()) {
            let partyId: string | null = null;
            if (t.party) {
              partyId = partyIds.get(t.party.toUpperCase()) ?? null;
              if (!partyId) {
                issue(
                  `representatives.${i}.terms.${j}.party`,
                  `Partido ${t.party} não existe: inclua-o em "parties".`,
                );
                continue;
              }
            }
            const startDate = toDay(t.startDate);
            const tf = {
              partyId,
              endDate: t.endDate ? toDay(t.endDate) : null,
              isActive: t.isActive,
              note: t.note ?? null,
              sourceUrl: t.sourceUrl,
            };
            const existing = await tx.representativeTerm.findUnique({
              where: {
                representativeId_office_startDate: {
                  representativeId: rep.id,
                  office: t.office,
                  startDate,
                },
              },
            });
            if (!existing) {
              await tx.representativeTerm.create({
                data: { representativeId: rep.id, office: t.office, startDate, ...tf },
              });
              count("terms", "created");
              touched ||= rep.status === "PUBLISHED";
            } else if (changed(existing, tf)) {
              await tx.representativeTerm.update({ where: { id: existing.id }, data: tf });
              count("terms", "updated");
              touched = true;
            } else count("terms", "unchanged");
          }

          for (const c of r.contacts) {
            const cf = {
              label: c.label ?? null,
              sourceUrl: c.sourceUrl,
              verifiedAt: toInstant(c.verifiedAt),
            };
            const key = {
              representativeId_channel_value: {
                representativeId: rep.id,
                channel: c.channel,
                value: c.value,
              },
            };
            const existing = await tx.representativeContact.findUnique({ where: key });
            if (!existing) {
              await tx.representativeContact.create({
                data: { representativeId: rep.id, channel: c.channel, value: c.value, ...cf },
              });
              count("contacts", "created");
              touched ||= rep.status === "PUBLISHED";
            } else if (changed(existing, cf)) {
              await tx.representativeContact.update({ where: key, data: cf });
              count("contacts", "updated");
              // Só a data de verificação mudou: não exige nova revisão.
              const { verifiedAt: _v, ...rest } = cf;
              if (changed(existing, rest)) touched = true;
            } else count("contacts", "unchanged");
          }
          for (const e of r.elections) {
            const ef = {
              turn: e.turn,
              candidateNumber: e.candidateNumber ?? null,
              partyAcronym: e.party?.toUpperCase() ?? null,
              result: e.result,
              votes: e.votes ?? null,
              tseCandidateId: e.tseCandidateId ?? null,
              declaredAssetsTotal: e.declaredAssetsTotal ?? null,
              declaredAssetsCount: e.declaredAssetsCount ?? null,
              sourceUrl: e.sourceUrl,
              votesSourceUrl: e.votesSourceUrl ?? null,
              assetsSourceUrl: e.assetsSourceUrl ?? null,
            };
            const key = {
              representativeId_year_office: {
                representativeId: rep.id,
                year: e.year,
                office: e.office,
              },
            };
            const existing = await tx.representativeElection.findUnique({ where: key });
            if (!existing) {
              await tx.representativeElection.create({
                data: { representativeId: rep.id, year: e.year, office: e.office, ...ef },
              });
              count("elections", "created");
              touched ||= rep.status === "PUBLISHED";
            } else if (
              changed(
                {
                  ...existing,
                  declaredAssetsTotal: existing.declaredAssetsTotal?.toFixed(2) ?? null,
                },
                ef,
              )
            ) {
              await tx.representativeElection.update({ where: key, data: ef });
              count("elections", "updated");
              touched = true;
            } else count("elections", "unchanged");
          }
          if (touched) await sendBack("representative", rep, r.ballotName);
        }

        // Referência a representante: pelo slug ou, se não houver, pelo nome parlamentar ou completo
        // escrito como slug (a Câmara nem sempre usa o mesmo nome do TSE). Nome que serve a duas
        // pessoas não resolve: fica como referência não encontrada.
        const repIds = new Map<string, string>();
        const repAliases = new Map<string, string | null>();
        const reps = await tx.representative.findMany({
          where: { municipalityId },
          select: { id: true, slug: true, ballotName: true, fullName: true },
        });
        for (const r of reps) repIds.set(r.slug, r.id);
        for (const r of reps)
          for (const alias of new Set([slugify(r.ballotName), slugify(r.fullName)])) {
            if (!alias || repIds.has(alias)) continue;
            const other = repAliases.get(alias);
            repAliases.set(alias, other === undefined || other === r.id ? r.id : null);
          }
        for (const [alias, id] of repAliases) if (id) repIds.set(alias, id);

        // ---------------------------------------------------------------- projetos
        const projectIds = new Map<string, string>();
        for (const [i, p] of data.projects.entries()) {
          const fields = {
            kind: p.kind,
            number: p.number,
            year: p.year,
            summary: p.summary,
            fullTextUrl: p.fullTextUrl ?? null,
            filedAt: p.filedAt ? toDay(p.filedAt) : null,
            stage: p.stage,
            topics: p.topics,
            affectsTaxes: p.affectsTaxes,
            sourceUrl: p.sourceUrl,
          };
          const hash = contentHash({ ...fields, filedAt: p.filedAt ?? null });
          const clash = await tx.legislativeProject.findUnique({
            where: {
              municipalityId_kind_number_year: {
                municipalityId,
                kind: p.kind,
                number: p.number,
                year: p.year,
              },
            },
            select: { externalId: true },
          });
          if (clash && clash.externalId !== p.externalId) {
            issue(
              `projects.${i}`,
              `${p.kind} ${p.number}/${p.year} já existe com outro identificador (${clash.externalId}).`,
            );
            continue;
          }
          let proj = await tx.legislativeProject.findUnique({
            where: { municipalityId_externalId: { municipalityId, externalId: p.externalId } },
          });
          let touched = false;
          if (!proj) {
            proj = await tx.legislativeProject.create({
              data: {
                municipalityId,
                externalId: p.externalId,
                ...fields,
                contentHash: hash,
                status: "AWAITING_REVIEW",
                origin: "MANUAL_IMPORT",
              },
            });
            count("projects", "created");
          } else if (proj.contentHash !== hash) {
            await tx.legislativeProject.update({
              where: { id: proj.id },
              data: { ...fields, contentHash: hash, version: { increment: 1 } },
            });
            count("projects", "updated");
            touched = true;
          } else count("projects", "unchanged");
          projectIds.set(p.externalId, proj.id);

          // Autores: conjunto substituído quando difere.
          const authors = [];
          for (const [j, a] of p.authors.entries()) {
            const representativeId = a.representative ? repIds.get(a.representative) : undefined;
            if (a.representative && !representativeId) {
              issue(
                `projects.${i}.authors.${j}.representative`,
                `Representante não encontrado: ${a.representative}`,
              );
              continue;
            }
            authors.push({ authorName: a.name, representativeId: representativeId ?? null });
          }
          const current = await tx.legislativeProjectAuthor.findMany({
            where: { projectId: proj.id },
            select: { authorName: true, representativeId: true },
          });
          const key = (xs: { authorName: string; representativeId: string | null }[]) =>
            JSON.stringify(xs.map((x) => `${x.authorName}|${x.representativeId ?? ""}`).sort());
          if (p.authors.length && key(current) !== key(authors)) {
            await tx.legislativeProjectAuthor.deleteMany({ where: { projectId: proj.id } });
            await tx.legislativeProjectAuthor.createMany({
              data: authors.map((a) => ({ projectId: proj.id, ...a })),
            });
            count("authors", current.length ? "updated" : "created");
            if (current.length) touched = true;
          } else if (p.authors.length) count("authors", "unchanged");

          // Documentos: acrescenta os que ainda não existem (pela URL).
          const docs = await tx.legislativeDocument.findMany({
            where: { projectId: proj.id },
            select: { url: true },
          });
          const known = new Set(docs.map((d) => d.url));
          for (const d of p.documents) {
            if (known.has(d.url)) {
              count("documents", "unchanged");
              continue;
            }
            await tx.legislativeDocument.create({
              data: {
                projectId: proj.id,
                kind: d.kind,
                title: d.title,
                url: d.url,
                date: d.date ? toDay(d.date) : null,
              },
            });
            known.add(d.url);
            count("documents", "created");
          }
          if (touched) await sendBack("project", proj, `${p.kind} ${p.number}/${p.year}`);
        }

        // ---------------------------------------------------------------- sessões
        const sessionIds = new Map<string, string>();
        for (const [i, s] of data.sessions.entries()) {
          const fields = {
            kind: s.kind,
            number: s.number ?? null,
            date: toInstant(s.date),
            minutesUrl: s.minutesUrl ?? null,
            agendaUrl: s.agendaUrl ?? null,
            sourceUrl: s.sourceUrl,
          };
          const where = {
            municipalityId_externalId: { municipalityId, externalId: s.externalId },
          };
          let row = await tx.legislativeSession.findUnique({ where });
          if (!row) {
            row = await tx.legislativeSession.create({
              data: { municipalityId, externalId: s.externalId, ...fields },
            });
            count("sessions", "created");
          } else if (changed(row, fields)) {
            row = await tx.legislativeSession.update({ where: { id: row.id }, data: fields });
            count("sessions", "updated");
          } else count("sessions", "unchanged");
          sessionIds.set(s.externalId, row.id);

          for (const [j, a] of s.attendance.entries()) {
            const representativeId = repIds.get(a.representative);
            if (!representativeId) {
              issue(
                `sessions.${i}.attendance.${j}.representative`,
                `Representante não encontrado: ${a.representative}`,
              );
              continue;
            }
            const af = { present: a.present, justification: a.justification ?? null };
            const k = { sessionId_representativeId: { sessionId: row.id, representativeId } };
            const existing = await tx.sessionAttendance.findUnique({ where: k });
            if (!existing) {
              await tx.sessionAttendance.create({
                data: { sessionId: row.id, representativeId, ...af },
              });
              count("attendance", "created");
            } else if (changed(existing, af)) {
              await tx.sessionAttendance.update({ where: k, data: af });
              count("attendance", "updated");
            } else count("attendance", "unchanged");
          }
        }

        // ------------------------------------------------------------------ votos
        for (const [i, v] of data.votes.entries()) {
          const projectId =
            projectIds.get(v.project) ??
            (
              await tx.legislativeProject.findUnique({
                where: { municipalityId_externalId: { municipalityId, externalId: v.project } },
                select: { id: true },
              })
            )?.id;
          const representativeId = repIds.get(v.representative);
          let sessionId: string | null = null;
          if (v.session) {
            sessionId =
              sessionIds.get(v.session) ??
              (
                await tx.legislativeSession.findUnique({
                  where: {
                    municipalityId_externalId: { municipalityId, externalId: v.session },
                  },
                  select: { id: true },
                })
              )?.id ??
              null;
            if (!sessionId) issue(`votes.${i}.session`, `Sessão não encontrada: ${v.session}`);
          }
          if (!projectId) issue(`votes.${i}.project`, `Projeto não encontrado: ${v.project}`);
          if (!representativeId)
            issue(`votes.${i}.representative`, `Representante não encontrado: ${v.representative}`);
          if (!projectId || !representativeId || (v.session && !sessionId)) continue;

          const votedAt = toInstant(v.votedAt);
          const vf = {
            sessionId,
            choice: v.choice,
            result: v.result ?? null,
            justification: v.justification ?? null,
            sourceUrl: v.sourceUrl,
          };
          const k = {
            projectId_representativeId_votedAt_roundLabel: {
              projectId,
              representativeId,
              votedAt,
              roundLabel: v.roundLabel,
            },
          };
          const existing = await tx.legislativeVote.findUnique({ where: k });
          if (!existing) {
            await tx.legislativeVote.create({
              data: { projectId, representativeId, votedAt, roundLabel: v.roundLabel, ...vf },
            });
            count("votes", "created");
          } else if (changed(existing, vf)) {
            await tx.legislativeVote.update({ where: k, data: vf });
            count("votes", "updated");
          } else count("votes", "unchanged");
        }

        // ------------------------------------------------------- leis e decretos
        for (const [i, l] of data.laws.entries()) {
          let projectId: string | null = null;
          if (l.project) {
            projectId =
              projectIds.get(l.project) ??
              (
                await tx.legislativeProject.findUnique({
                  where: { municipalityId_externalId: { municipalityId, externalId: l.project } },
                  select: { id: true },
                })
              )?.id ??
              null;
            if (!projectId) {
              issue(`laws.${i}.project`, `Projeto não encontrado: ${l.project}`);
              continue;
            }
          }
          const fields = {
            summary: l.summary,
            sanctionedAt: l.sanctionedAt ? toDay(l.sanctionedAt) : null,
            publishedAt: l.publishedAt ? toDay(l.publishedAt) : null,
            effectiveFrom: l.effectiveFrom ? toDay(l.effectiveFrom) : null,
            revokedAt: l.revokedAt ? toDay(l.revokedAt) : null,
            officialUrl: l.officialUrl,
            projectId,
          };
          const hash = contentHash({ ...l });
          const existing = await tx.law.findUnique({
            where: {
              municipalityId_kind_number_year: {
                municipalityId,
                kind: l.kind,
                number: l.number,
                year: l.year,
              },
            },
          });
          if (projectId) {
            const other = await tx.law.findUnique({ where: { projectId }, select: { id: true } });
            if (other && other.id !== existing?.id) {
              issue(`laws.${i}.project`, `O projeto ${l.project} já está ligado a outra lei.`);
              continue;
            }
          }
          const label = `${l.kind} ${l.number}/${l.year}`;
          if (!existing) {
            await tx.law.create({
              data: {
                municipalityId,
                kind: l.kind,
                number: l.number,
                year: l.year,
                ...fields,
                contentHash: hash,
                status: "AWAITING_REVIEW",
                origin: "MANUAL_IMPORT",
              },
            });
            count("laws", "created");
          } else if (existing.contentHash !== hash) {
            const back = existing.status === "PUBLISHED";
            await tx.law.update({
              where: { id: existing.id },
              data: {
                ...fields,
                contentHash: hash,
                ...(back ? { status: "AWAITING_REVIEW" } : {}),
              },
            });
            if (back) result.backToReview.push({ type: "law", id: existing.id, label });
            count("laws", "updated");
          } else count("laws", "unchanged");
        }
        for (const d of data.decrees) {
          const fields = {
            summary: d.summary,
            publishedAt: d.publishedAt ? toDay(d.publishedAt) : null,
            officialUrl: d.officialUrl,
          };
          const hash = contentHash({ ...d });
          const existing = await tx.decree.findUnique({
            where: {
              municipalityId_number_year: { municipalityId, number: d.number, year: d.year },
            },
          });
          if (!existing) {
            await tx.decree.create({
              data: {
                municipalityId,
                number: d.number,
                year: d.year,
                ...fields,
                contentHash: hash,
                status: "AWAITING_REVIEW",
                origin: "MANUAL_IMPORT",
              },
            });
            count("decrees", "created");
          } else if (existing.contentHash !== hash) {
            const back = existing.status === "PUBLISHED";
            await tx.decree.update({
              where: { id: existing.id },
              data: {
                ...fields,
                contentHash: hash,
                ...(back ? { status: "AWAITING_REVIEW" } : {}),
              },
            });
            if (back)
              result.backToReview.push({
                type: "decree",
                id: existing.id,
                label: `Decreto ${d.number}/${d.year}`,
              });
            count("decrees", "updated");
          } else count("decrees", "unchanged");
        }

        result.ok = result.issues.length === 0;
        if (opts.dryRun || !result.ok) throw new Rollback();

        // ---------------------------------------- registro do arquivo e auditoria
        const source = await tx.publicSource.upsert({
          where: { slug: MANUAL_IMPORT_SOURCE_SLUG },
          update: {},
          create: {
            slug: MANUAL_IMPORT_SOURCE_SLUG,
            municipalityId,
            name: "Importação manual auditável — legislativo",
            publisher: "Equipe editorial do Gravataí360 (a partir de fontes oficiais citadas)",
            kind: "MANUAL",
            baseUrl: data.source.url,
            health: "MANUAL_ONLY",
            notes:
              "Arquivos enviados por editores no painel. Cada registro cita a página oficial de origem.",
          },
        });
        await tx.sourceDocument.upsert({
          where: { sourceId_externalId: { sourceId: source.id, externalId: result.fileHash } },
          update: {},
          create: {
            sourceId: source.id,
            municipalityId,
            externalId: result.fileHash,
            title: data.source.description,
            url: data.source.url,
            mimeType: "application/json",
            contentHash: result.fileHash,
            status: "VALIDATED",
            origin: "MANUAL_IMPORT",
            rawData: data as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: opts.actorId,
            action: "legislative.import",
            entityType: "source_document",
            entityId: result.fileHash,
            after: {
              source: data.source,
              counts: result.counts,
              backToReview: result.backToReview,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      },
      { timeout: 300_000, maxWait: 10_000 },
    );
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return result;
}
