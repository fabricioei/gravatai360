import type { Metadata } from "next";
import { prisma } from "@g360/database";
import {
  RESCUE,
  RESCUE_COMMITMENT_STATUS_LABEL,
  RESCUE_PILLARS,
  RESCUE_STANCE_LABEL,
  RESCUE_STEP_STATUS_LABEL,
  formatDate,
  formatDay,
  publicCount,
} from "@g360/shared";
import { PrintButton } from "@/components/resgate/print-button";
import {
  DEFAULT_PROPOSAL,
  campaignStats,
  getSetting,
  listApprovedSuggestions,
  listCommitments,
  listIndicators,
  rescueCouncilors,
  rescueUrl,
  signaturesByNeighborhood,
  requireCampaignVisible,
} from "@/lib/resgate";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Relatório da campanha Gravataí pela Vida",
  description:
    "Relatório consolidado da campanha pelo resgate voluntário em Gravataí, com dados agregados e fontes.",
  alternates: { canonical: "/resgate-voluntario/relatorio" },
};

const nf = new Intl.NumberFormat("pt-BR");

/**
 * Relatório consolidado para entregar a vereadores, Prefeitura e imprensa. Só dados agregados e
 * conteúdo já publicado com fonte; nenhum nome, e-mail ou endereço de quem assinou.
 */
export default async function CampaignReport() {
  await requireCampaignVisible();
  const proposal = await getSetting("proposal", DEFAULT_PROPOSAL);
  const [stats, hoods, steps, councilors, commitments, indicators, suggestions] = await Promise.all(
    [
      campaignStats(),
      signaturesByNeighborhood(),
      prisma.rescueTimelineStep.findMany({ orderBy: { sortOrder: "asc" } }),
      rescueCouncilors(proposal.projectId),
      listCommitments(),
      listIndicators(),
      listApprovedSuggestions(),
    ],
  );
  const shownHoods = hoods.filter((h) => publicCount(h.count) !== null);
  const few = hoods.length - shownHoods.length;
  const stanceCount = (k: keyof typeof RESCUE_STANCE_LABEL) =>
    councilors.filter((c) => (c.position?.stance ?? "NONE_FOUND") === k).length;
  const pillar = (s: string) => RESCUE_PILLARS.find((p) => p.slug === s)?.title ?? s;

  return (
    <article className="print-report container-page max-w-4xl space-y-10 py-12">
      <header className="space-y-3">
        <p className="text-sm font-medium text-muted-foreground">
          Gravataí360 · relatório da campanha
        </p>
        <h1 className="display-2 text-balance">Gravataí pela Vida — Resgate Voluntário</h1>
        <p className="text-muted-foreground">
          {RESCUE.petitionTitle}. Gerado em {formatDate(new Date())}. Dados agregados; nenhum dado
          pessoal de apoiadores. Página da campanha: {rescueUrl()}
        </p>
        <p className="text-xs text-muted-foreground">
          Este relatório reúne manifestações de apoio coletadas pelo portal. Não constitui
          iniciativa popular de lei.
        </p>
        <PrintButton />
      </header>

      <section className="space-y-3">
        <h2 className="section-title">Números da mobilização</h2>
        <table className="data-plain w-full text-sm">
          <tbody>
            <tr>
              <td>Assinaturas confirmadas por e-mail</td>
              <td className="text-right tabular-nums">{nf.format(stats.signatures)}</td>
            </tr>
            <tr>
              <td>Apoiadores únicos que usaram a moldura</td>
              <td className="text-right tabular-nums">{nf.format(stats.devices)}</td>
            </tr>
            <tr>
              <td>Bairros com assinaturas</td>
              <td className="text-right tabular-nums">{nf.format(stats.neighborhoods)}</td>
            </tr>
            <tr>
              <td>Recados publicados no mural (moderados)</td>
              <td className="text-right tabular-nums">{nf.format(stats.messages)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Assinaturas por bairro</h2>
        {shownHoods.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ainda sem bairro com 3 ou mais assinaturas.
          </p>
        ) : (
          <table className="data-plain w-full text-sm">
            <tbody>
              {shownHoods.map((h) => (
                <tr key={h.key}>
                  <td>{h.name}</td>
                  <td className="text-right tabular-nums">{nf.format(h.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {few > 0 && (
          <p className="text-xs text-muted-foreground">
            Mais {few} bairro(s) com menos de 3 assinaturas, não detalhados para proteger quem
            assinou.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Situação da proposta</h2>
        <ol className="space-y-1.5 text-sm">
          {steps.map((s) => (
            <li key={s.id}>
              {s.sortOrder}. {s.title}: <strong>{RESCUE_STEP_STATUS_LABEL[s.status]}</strong>
              {s.date && ` (${formatDay(s.date)})`}
              {s.sourceUrl && ` · fonte: ${s.sourceLabel ?? s.sourceUrl}`}
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">Vereadores</h2>
        <p className="text-sm">
          {(Object.keys(RESCUE_STANCE_LABEL) as (keyof typeof RESCUE_STANCE_LABEL)[])
            .map((k) => `${RESCUE_STANCE_LABEL[k]}: ${stanceCount(k)}`)
            .join(" · ")}
        </p>
        <p className="text-xs text-muted-foreground">
          Posicionamento público documentado, separado do voto oficial. Não ter manifestação
          localizada não significa ser contra.
        </p>
        <ul className="space-y-1 text-sm">
          {councilors
            .filter((c) => c.position && c.position.stance !== "NONE_FOUND")
            .map((c) => (
              <li key={c.id}>
                {c.name}: {RESCUE_STANCE_LABEL[c.position!.stance]}
                {c.position!.sourceLabel && ` (fonte: ${c.position!.sourceLabel})`}
              </li>
            ))}
        </ul>
      </section>

      {commitments.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Compromissos públicos</h2>
          <ul className="space-y-1.5 text-sm">
            {commitments.map((c) => (
              <li key={c.id}>
                {c.title} ({c.authority}):{" "}
                <strong>{RESCUE_COMMITMENT_STATUS_LABEL[c.status]}</strong>
                {c.sourceLabel && ` · fonte: ${c.sourceLabel}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="section-title">Impacto do serviço</h2>
        <ul className="space-y-1 text-sm">
          {indicators.map((i) => (
            <li key={i.key}>
              {i.label}:{" "}
              {i.published && i.value !== null && i.source
                ? `${nf.format(Number(i.value))}${i.unit ? ` ${i.unit}` : ""} (${i.source}${i.period ? `, ${i.period}` : ""})`
                : "dados aguardando confirmação"}
            </li>
          ))}
        </ul>
      </section>

      {suggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Sugestões da população (moderadas)</h2>
          <ul className="space-y-2 text-sm">
            {suggestions.map((s) => (
              <li key={s.id}>
                <span className="font-medium">{pillar(s.pillar)}:</span> {s.text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
