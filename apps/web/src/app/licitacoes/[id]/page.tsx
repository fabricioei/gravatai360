import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MODALITY_LABEL,
  formatBRL,
  formatDate,
  formatDateTime,
  formatDay,
  pncpEditalUrl,
  procurementFlags,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { PlainSummary } from "@/components/plain-summary";
import { SourceLink } from "@/components/legislative";
import { AttentionFlags, Field, OfficialDataNote } from "@/components/procurement";
import { ProcurementItems } from "@/components/procurement-items";
import { formatDocument, getProcurement, getProcurementItems } from "@/lib/procurement";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getProcurement(id).catch(() => null);
  if (!p) return { title: "Licitação não encontrada" };
  return {
    title: `${MODALITY_LABEL[p.modality]} — ${p.object.slice(0, 60)}`,
    description: p.object.slice(0, 200),
  };
}

/** Link do sistema de origem; a consulta à API do PNCP não serve de página para o cidadão. */
function originUrl(url: string) {
  return /^https:\/\//.test(url) && !/^https:\/\/pncp\.gov\.br\/api\//.test(url) ? url : null;
}

export default async function ProcurementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProcurement(id);
  if (!p) notFound();
  const items = await getProcurementItems(p.id).catch(() => []);
  const raw = (p.rawData ?? {}) as Record<string, unknown>;
  const legal = raw.amparoLegal as { nome?: string } | undefined;
  const flags = procurementFlags(p);
  const fromLicitacon = p.externalId.startsWith("licitacon:");
  const sourceName = fromLicitacon
    ? "LicitaCon, dados abertos do Tribunal de Contas do RS (TCE-RS)"
    : "Portal Nacional de Contratações Públicas (PNCP)";
  const pncpPage = fromLicitacon ? null : pncpEditalUrl(p.rawData);
  // Mesma compra publicada duas vezes no PNCP (Portal de Compras Públicas e sistema da secretaria).
  const twins = [
    { ...p, current: true },
    ...(p.duplicateOf ? [{ ...p.duplicateOf, current: false }] : []),
    ...p.duplicates.map((d) => ({ ...d, current: false })),
  ];
  // O Atende.Net não permite coleta automática (robots.txt); fica só como link para o portal do órgão.
  const agencyPortal = /\bCM\b|C[ÂA]MARA/i.test(p.agency ?? "")
    ? "https://camaragravatai.atende.net/"
    : /\bPM\b|PREFEITURA/i.test(p.agency ?? "")
      ? "https://gravatai.atende.net/"
      : null;

  return (
    <>
      <PageHeader
        eyebrow="Licitação"
        title={MODALITY_LABEL[p.modality] ?? "Contratação"}
        description={p.object}
      />
      <div className="container-page grid grid-cols-1 gap-6 py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <PlainSummary kind="procurement" id={p.id} />
          <dl className="grid gap-5 rounded-[1.75rem] bg-muted p-6 sm:grid-cols-2 sm:p-8">
            <Field label="Valor estimado">
              {p.estimatedValue !== null ? formatBRL(p.estimatedValue) : "Não informado"}
            </Field>
            <Field label="Valor homologado">
              {p.awardedValue !== null
                ? formatBRL(p.awardedValue)
                : "Ainda não homologado ou não informado"}
            </Field>
            <Field label="Órgão">{p.agency ?? "Não informado"}</Field>
            <Field label="Situação na fonte">{p.status ?? "Não informada"}</Field>
            <Field label="Processo">{p.processNumber ?? "Não informado"}</Field>
            {fromLicitacon ? (
              <Field label="Identificação no LicitaCon (TCE-RS)">
                {p.externalId.replace(/^licitacon:/, "").replace(/:/g, " · ")}
              </Field>
            ) : (
              <Field label="Número de controle no PNCP">{p.externalId}</Field>
            )}
            {p.publishedAt && <Field label="Publicada em">{formatDate(p.publishedAt)}</Field>}
            {p.openingAt && (
              <Field label="Abertura das propostas">{formatDateTime(p.openingAt)}</Field>
            )}
            {legal?.nome && <Field label="Amparo legal">{legal.nome}</Field>}
            {raw.srp === true && <Field label="Registro de preços">Sim</Field>}
          </dl>
          {twins.length > 1 && (
            <section aria-labelledby="publicacoes" className="panel space-y-3 p-5 sm:p-6">
              <h2 id="publicacoes" className="font-semibold">
                Mesma compra publicada duas vezes no PNCP
              </h2>
              <p className="text-sm text-muted-foreground">
                A Prefeitura publicou esta compra duas vezes no PNCP, com números de processo
                diferentes: uma pelo Portal de Compras Públicas e outra pelo sistema da secretaria.
                Objeto, valor estimado e data coincidem. Nas listas e nos totais aparece só{" "}
                {p.duplicateOf ? (
                  <Link href={`/licitacoes/${p.duplicateOf.id}`} className="underline">
                    a publicação do Portal de Compras
                  </Link>
                ) : (
                  "esta publicação"
                )}
                , para não contar a compra em dobro.
              </p>
              <ul className="divide-y divide-border text-sm">
                {twins.map((t) => {
                  const page = pncpEditalUrl(t.rawData);
                  return (
                    <li key={t.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                      <span className="font-medium">
                        {t.current ? (
                          <>Processo {t.processNumber ?? "não informado"} (esta página)</>
                        ) : (
                          <Link href={`/licitacoes/${t.id}`} className="underline">
                            Processo {t.processNumber ?? "não informado"}
                          </Link>
                        )}
                      </span>
                      <span className="text-muted-foreground">
                        {t.agency ?? "Órgão não informado"}
                      </span>
                      {page && (
                        <a
                          href={page}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Ver no PNCP
                        </a>
                      )}
                      {originUrl(t.sourceUrl) && (
                        <a
                          href={t.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Ver no sistema de origem
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <AttentionFlags flags={flags} detailed />
          <ProcurementItems items={items} />
          <section aria-labelledby="contratos" className="space-y-3">
            <h2 id="contratos" className="section-title">
              Contratos desta licitação
            </h2>
            {p.contracts.length === 0 ? (
              <p className="text-muted-foreground">
                Nenhum contrato ligado a esta licitação foi publicado na fonte até a última coleta.
              </p>
            ) : (
              <ul className="space-y-2">
                {p.contracts.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-2xl border border-border bg-surface p-4 text-sm"
                  >
                    <Link href={`/contratos/${c.id}`} className="font-medium underline">
                      Contrato {c.number}
                    </Link>{" "}
                    · {formatBRL(c.value)}
                    {c.supplier
                      ? ` · ${c.supplier.name} (${formatDocument(c.supplier.document)})`
                      : ""}
                    {c.signedAt ? ` · assinado em ${formatDay(c.signedAt)}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <aside className="space-y-3">
          {pncpPage && <SourceLink href={pncpPage} label="Ver no PNCP" />}
          {!pncpPage ? (
            <SourceLink href={p.sourceUrl} label="Ver na fonte oficial" />
          ) : (
            originUrl(p.sourceUrl) && (
              <SourceLink href={p.sourceUrl} label="Ver no sistema de origem" />
            )
          )}
          {agencyPortal && (
            <SourceLink href={agencyPortal} label="Portal de transparência do órgão (Atende.Net)" />
          )}
          <OfficialDataNote source={sourceName} collectedAt={p.collectedAt} />
          {p.version > 1 && (
            <p className="text-xs text-muted-foreground">
              Este registro mudou na origem {p.version - 1} vez(es) desde a primeira coleta.
            </p>
          )}
          <p className="text-xs">
            <Link href="/correcoes" className="underline">
              Encontrou um erro? Sugira uma correção
            </Link>
          </p>
        </aside>
      </div>
    </>
  );
}
