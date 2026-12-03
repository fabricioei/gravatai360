import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MODALITY_LABEL,
  formatBRL,
  formatDate,
  formatDateTime,
  formatDay,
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
          <SourceLink href={p.sourceUrl} label="Ver na fonte oficial" />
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
