import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { PRICE_DISCLAIMER } from "@g360/shared";
import {
  AboveReferenceBadge,
  PriceReferenceNote,
  PriceSamples,
  formatPct,
  formatUnitPrice,
} from "@/components/price-alerts";
import type { getProcurementItems } from "@/lib/procurement";

type Item = Awaited<ReturnType<typeof getProcurementItems>>[number];

const RESULT: Record<string, string> = {
  D: "Deserto",
  F: "Fracassado",
  N: "Anulado",
  R: "Revogado",
};

const MAX_ROWS = 300;

const itemLabel = (i: Item) => (i.lot > 0 ? `Lote ${i.lot}, item ${i.number}` : `Item ${i.number}`);

/** Itens da licitação, com os que estão acima da referência de preço destacados em vermelho. */
export function ProcurementItems({ items }: { items: Item[] }) {
  if (items.length === 0) return null;
  const alerts = items.filter((i) => i.alert);
  const shown = items.slice(0, MAX_ROWS);
  return (
    <section aria-labelledby="itens" className="space-y-4">
      <h2 id="itens" className="section-title">
        Itens e preços
      </h2>

      {alerts.length > 0 && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-medium text-danger">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            {alerts.length} {alerts.length === 1 ? "item" : "itens"} acima da referência de preço
          </p>
          <ul className="border-t border-foreground/15">
            {alerts.map((i) => {
              const ref = i.priceReference!;
              return (
                <li
                  key={i.id}
                  id={`item-${i.id}`}
                  className="scroll-mt-24 border-b border-border border-l-2 border-l-danger py-4 pl-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="max-w-xl">
                      <span className="label-mono text-muted-foreground">{itemLabel(i)}</span>
                      <span className="block font-medium">{i.description}</span>
                    </p>
                    <AboveReferenceBadge pct={i.pricePct} />
                  </div>
                  <p className="mt-2 text-sm">
                    Gravataí pagou{" "}
                    <strong className="tabular-nums text-danger">
                      {formatUnitPrice(i.awardedUnit!)}
                    </strong>
                    {i.unit ? ` por ${i.unit}` : ""}. A mediana de {ref.sampleCount} compras do
                    mesmo item por {ref.agencyCount} órgãos do RS foi{" "}
                    <strong className="tabular-nums">{formatUnitPrice(ref.median)}</strong> (metade
                    das compras entre {formatUnitPrice(ref.q1)} e {formatUnitPrice(ref.q3)}).
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-accent-strong underline">
                      Ver as {ref.sampleCount} compras usadas na comparação
                    </summary>
                    <div className="mt-2 space-y-2">
                      <PriceSamples samples={ref.samples} total={ref.sampleCount} />
                      <PriceReferenceNote
                        sourceYears={ref.sourceYears}
                        computedAt={ref.computedAt}
                      />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            {PRICE_DISCLAIMER}{" "}
            <Link href="/licitacoes/precos#metodologia" className="underline">
              Metodologia
            </Link>
          </p>
        </div>
      )}

      <div
        className="data-frame"
        role="region"
        aria-label="Itens da licitação (role para o lado)"
        tabIndex={0}
      >
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Itens da licitação</caption>
          <thead className="data-head">
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="text-right">
                Quantidade
              </th>
              <th scope="col" className="text-right">
                Estimado (unit.)
              </th>
              <th scope="col" className="text-right">
                Homologado (unit.)
              </th>
              <th scope="col" className="text-right">
                Referência RS
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const ref = i.priceReference;
              const comparable = ref && i.priceStatus && i.priceStatus !== "INSUFFICIENT";
              return (
                <tr
                  key={i.id}
                  className={`border-t border-border align-top ${i.alert ? "bg-danger/5" : ""}`}
                >
                  <td className="py-2 pr-3">
                    <span className="label-mono block text-muted-foreground">{itemLabel(i)}</span>
                    {i.description}
                    {i.priceReview === "DISMISSED" && (
                      <span className="block text-xs text-muted-foreground">
                        Comparação de preço retirada após revisão
                        {i.priceReviewNote ? `: ${i.priceReviewNote}` : "."}
                      </span>
                    )}
                    {i.result && RESULT[i.result] && (
                      <span className="block text-xs text-muted-foreground">
                        {RESULT[i.result]}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {i.quantity !== null ? i.quantity.toLocaleString("pt-BR") : "—"}
                    {i.unit ? ` ${i.unit}` : ""}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {i.estimatedUnit !== null ? formatUnitPrice(i.estimatedUnit) : "—"}
                  </td>
                  <td
                    className={`py-2 pr-3 text-right tabular-nums ${i.alert ? "font-medium text-danger" : ""}`}
                  >
                    {i.awardedUnit !== null && i.awardedUnit > 0
                      ? formatUnitPrice(i.awardedUnit)
                      : "—"}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {comparable ? (
                      <>
                        {formatUnitPrice(ref.median)}
                        {i.pricePct !== null && i.priceStatus !== "NOT_COMPARABLE" && (
                          <span
                            className={`block text-xs ${i.alert ? "text-danger" : "text-muted-foreground"}`}
                          >
                            {formatPct(i.pricePct)}
                          </span>
                        )}
                        {i.priceStatus === "NOT_COMPARABLE" && (
                          <span className="block text-xs text-muted-foreground">
                            preços muito dispersos
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Fonte dos itens: LicitaCon (TCE-RS). “Referência RS” é a mediana do mesmo item em compras de
        outros órgãos do RS; aparece só quando há pelo menos 5 compras de 3 órgãos.
        {items.length > MAX_ROWS ? ` Mostrando ${MAX_ROWS} de ${items.length} itens.` : ""}
      </p>
    </section>
  );
}
