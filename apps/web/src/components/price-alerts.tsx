import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { PRICE_DISCLAIMER, PRICE_RULES, PRICE_SOURCE, formatDateTime } from "@g360/shared";
import { SourceLink } from "@/components/legislative";
import type { PriceSampleView } from "@/lib/procurement";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlFine = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** Preço unitário: centavos de centavo aparecem em itens baratos (ex.: comprimido a R$ 0,588). */
export function formatUnitPrice(v: number) {
  return (Math.abs(v) < 10 ? brlFine : brl).format(v);
}

const pctFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
export const formatPct = (v: number) => `${v > 0 ? "+" : ""}${pctFmt.format(v)}%`;

export const yearsLabel = (years: number[]) =>
  years.length === 0
    ? "—"
    : years.length === 1
      ? String(years[0])
      : `${Math.min(...years)} e ${Math.max(...years)}`;

/** Aviso vermelho no topo de /licitacoes quando há itens acima da referência. */
export function PriceAlertBanner({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <section
      aria-labelledby="alerta-precos"
      className="border-l-2 border-danger bg-danger/5 px-4 py-4 sm:px-5"
    >
      <h2 id="alerta-precos" className="flex items-center gap-2 font-medium text-danger">
        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        {count.toLocaleString("pt-BR")} {count === 1 ? "item" : "itens"} acima da referência de
        preço
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        Preço homologado pelo menos {PRICE_RULES.minAbovePct}% acima da mediana de compras do mesmo
        item por outros órgãos do RS, segundo os dados do LicitaCon (TCE-RS).
      </p>
      <p className="mt-2 text-sm">
        <Link href="/licitacoes/precos" className="font-medium text-danger underline">
          Ver os itens, a base de comparação e a metodologia
        </Link>
      </p>
    </section>
  );
}

/** Rótulo vermelho do item acima da referência. */
export function AboveReferenceBadge({ pct }: { pct: number | null }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger ring-1 ring-inset ring-danger/25">
      <TriangleAlert className="size-3" aria-hidden="true" />
      {pct !== null ? `${formatPct(pct)} acima da referência` : "Acima da referência"}
    </span>
  );
}

/** Compras usadas como base de comparação, para quem quiser conferir uma a uma. */
export function PriceSamples({ samples, total }: { samples: PriceSampleView[]; total: number }) {
  const sorted = [...samples].sort((a, b) => a.unitPrice - b.unitPrice);
  return (
    <div
      className="data-frame"
      role="region"
      aria-label="Compras usadas na comparação (role para o lado)"
      tabIndex={0}
    >
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Compras do mesmo item por outros órgãos do RS</caption>
        <thead className="data-head">
          <tr>
            <th scope="col">Órgão</th>
            <th scope="col">Licitação</th>
            <th scope="col" className="text-right">
              Quantidade
            </th>
            <th scope="col" className="text-right">
              Preço unitário
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((s, i) => (
            <tr key={i} className="border-t border-border">
              <td className="py-2 pr-3">{s.agencyName ?? `Órgão ${s.agencyCode} (TCE-RS)`}</td>
              <td className="py-2 pr-3">
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.procurement}
                  </a>
                ) : (
                  s.procurement
                )}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {s.quantity != null ? s.quantity.toLocaleString("pt-BR") : "—"}
              </td>
              <td className="py-2 text-right tabular-nums">{formatUnitPrice(s.unitPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {total > sorted.length && (
        <p className="py-2 text-xs text-muted-foreground">
          Mostrando {sorted.length} de {total} compras.
        </p>
      )}
    </div>
  );
}

/** Metodologia pública da comparação de preços. */
export function PriceMethodology({ id = "metodologia" }: { id?: string }) {
  return (
    <section aria-labelledby={id} className="max-w-3xl space-y-3 text-sm leading-relaxed">
      <h2 id={id} className="section-title">
        Como a referência é calculada
      </h2>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          <strong>Fonte.</strong> Tabela de itens do{" "}
          <a
            href={PRICE_SOURCE.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {PRICE_SOURCE.name}
          </a>
          , arquivos “Licitações Consolidado” de cada ano, com o preço unitário homologado de cada
          item comprado pelos órgãos do RS.
        </li>
        <li>
          <strong>Mesmo item.</strong> Descrição igual depois de tirar acentos, pontuação,
          maiúsculas e expressões como “conforme termo de referência”, e mesma unidade de medida
          (UN, KG, comprimido…). Descrições genéricas e itens com preço global (verba, lote,
          serviço) ficam de fora.
        </li>
        <li>
          <strong>Base de comparação.</strong> Compras de outros órgãos do RS (os de Gravataí não
          entram) no ano da licitação e no anterior. Itens desertos, fracassados, anulados ou
          revogados e itens de obra com BDI não entram.
        </li>
        <li>
          <strong>Referência.</strong> Mediana dos preços unitários: metade das compras pagou menos,
          metade pagou mais. A mediana não é puxada por um valor extremo.
        </li>
        <li>
          <strong>Alerta.</strong> Preço homologado em Gravataí pelo menos {PRICE_RULES.minAbovePct}
          % acima da mediana, com no mínimo {PRICE_RULES.minSamples} compras de pelo menos{" "}
          {PRICE_RULES.minAgencies} órgãos diferentes. Quando os preços da base variam demais (o
          maior quarto custa mais de {PRICE_RULES.maxSpread} vezes o menor), o item é tratado como
          não comparável e não recebe alerta.
        </li>
        <li>
          <strong>Revisão humana.</strong> A equipe pode ocultar um alerta quando a comparação não é
          justa (por exemplo, especificação diferente apesar da mesma descrição). A ocultação fica
          registrada na auditoria.
        </li>
      </ol>
      <p className="text-muted-foreground">{PRICE_DISCLAIMER}</p>
      <p className="text-xs">
        <Link href="/correcoes" className="underline">
          Viu uma comparação indevida? Sugira uma correção
        </Link>
      </p>
    </section>
  );
}

/** Nota de procedência da referência de um item. */
export function PriceReferenceNote({
  sourceYears,
  computedAt,
}: {
  sourceYears: number[];
  computedAt: Date;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>
        Base: LicitaCon consolidado {yearsLabel(sourceYears)}, calculada em{" "}
        {formatDateTime(computedAt)}.
      </span>
      {sourceYears.map((y) => (
        <SourceLink key={y} href={PRICE_SOURCE.datasetUrl(y)} label={`Conjunto ${y} no TCE-RS`} />
      ))}
    </p>
  );
}
