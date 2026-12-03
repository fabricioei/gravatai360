import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MODALITY_LABEL, contractFlags, formatBRL, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { PlainSummary } from "@/components/plain-summary";
import { SourceLink } from "@/components/legislative";
import { AttentionFlags, Field, OfficialDataNote } from "@/components/procurement";
import { formatDocument, getContract } from "@/lib/procurement";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const c = await getContract(id).catch(() => null);
  if (!c) return { title: "Contrato não encontrado" };
  return { title: `Contrato ${c.number}`, description: c.object.slice(0, 200) };
}

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getContract(id);
  if (!c) notFound();
  const fromLicitacon = c.externalId.startsWith("licitacon:");
  // O Atende.Net não permite coleta automática (robots.txt); fica só como link para o portal do órgão.
  const agencyPortal = /\bCM\b|C[ÂA]MARA/i.test(c.agency ?? "")
    ? "https://camaragravatai.atende.net/"
    : /\bPM\b|PREFEITURA/i.test(c.agency ?? "")
      ? "https://gravatai.atende.net/"
      : null;
  const flags = contractFlags({
    initialValue: c.initialValue,
    globalValue: c.globalValue,
    endsAt: c.endsAt,
  });

  return (
    <>
      <PageHeader eyebrow="Contrato" title={`Contrato ${c.number}`} description={c.object} />
      <div className="container-page grid gap-6 py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <PlainSummary kind="contract" id={c.id} />
          <dl className="grid gap-5 rounded-[1.75rem] bg-muted p-6 sm:grid-cols-2 sm:p-8">
            <Field label="Valor global">{formatBRL(c.globalValue ?? c.value)}</Field>
            {c.initialValue !== null && (
              <Field label="Valor inicial">{formatBRL(c.initialValue)}</Field>
            )}
            {c.accumulatedValue !== null && (
              <Field label="Valor acumulado (aditivos e apostilamentos)">
                {formatBRL(c.accumulatedValue)}
              </Field>
            )}
            <Field label="Fornecedor">
              {c.supplier ? (
                <>
                  <Link href={`/fornecedores/${c.supplier.id}`} className="underline">
                    {c.supplier.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {formatDocument(c.supplier.document)}
                  </span>
                </>
              ) : (
                "Não informado"
              )}
            </Field>
            <Field label="Órgão">{c.agency ?? "Não informado"}</Field>
            <Field label="Assinatura">{c.signedAt ? formatDay(c.signedAt) : "Não informada"}</Field>
            <Field label="Vigência">
              {c.startsAt ? formatDay(c.startsAt) : "?"} a {c.endsAt ? formatDay(c.endsAt) : "?"}
            </Field>
            {c.kind && <Field label="Tipo">{c.kind}</Field>}
            {c.isRevenue && <Field label="Natureza">Gera receita para o órgão</Field>}
            {fromLicitacon ? (
              <Field label="Identificação no LicitaCon (TCE-RS)">
                {c.externalId.replace(/^licitacon:/, "").replace(/:/g, " · ")}
              </Field>
            ) : (
              <Field label="Número de controle no PNCP">{c.externalId}</Field>
            )}
            <Field label="Licitação de origem">
              {c.procurement ? (
                <Link href={`/licitacoes/${c.procurement.id}`} className="underline">
                  {MODALITY_LABEL[c.procurement.modality]}
                  {c.procurement.processNumber ? ` · processo ${c.procurement.processNumber}` : ""}
                </Link>
              ) : (
                "Não localizada nas licitações coletadas"
              )}
            </Field>
          </dl>
          <AttentionFlags flags={flags} detailed />
          {c.amendments.length > 0 && (
            <section aria-labelledby="aditivos" className="space-y-3">
              <h2 id="aditivos" className="section-title">
                Aditivos ({c.amendments.length})
              </h2>
              <ul className="space-y-2">
                {c.amendments.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-2xl border border-border bg-surface p-4 text-sm"
                  >
                    <span className="font-medium">Alteração {a.number}</span> · {a.kind}
                    {a.valueDelta !== null ? ` · ${formatBRL(Number(a.valueDelta))}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="space-y-3">
          <SourceLink href={c.sourceUrl} label="Ver na fonte oficial" />
          {agencyPortal && (
            <SourceLink href={agencyPortal} label="Portal de transparência do órgão (Atende.Net)" />
          )}
          <OfficialDataNote
            source={
              fromLicitacon
                ? "LicitaCon, dados abertos do Tribunal de Contas do RS (TCE-RS)"
                : "Portal Nacional de Contratações Públicas (PNCP)"
            }
            collectedAt={c.collectedAt}
          />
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
