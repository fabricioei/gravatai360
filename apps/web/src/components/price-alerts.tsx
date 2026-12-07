import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { PRICE_DISCLAIMER, PRICE_RULES, PRICE_SOURCE, formatDateTime } from "@g360/shared";
import { SourceLink } from "@/components/legislative";
import type { PriceExcessSummary } from "@g360/shared";
import { AGENCY_GROUP_LABEL } from "@/components/procurement";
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

const brlWhole = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
/** Totais: reais inteiros a partir de R$ 1.000; abaixo disso, com centavos. */
export const formatTotal = (v: number) => (Math.abs(v) >= 1000 ? brlWhole : brl).format(v);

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
      className="data-plain"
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
      <h2 id={id} className="section-title scroll-mt-24">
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
          <strong>Diferença estimada.</strong> No topo da página, somamos, para cada item acima da
          referência, (preço homologado em Gravataí − mediana) × quantidade da licitação. Itens sem
          quantidade na fonte ficam fora da soma, e a página diz quantos. A quantidade é a licitada:
          em atas de registro de preços nem tudo é comprado, então o gasto real pode ser menor. É
          uma estimativa de comparação com a mediana regional, não um prejuízo comprovado.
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

/**
 * Destaque do topo de /licitacoes/precos: quanto os itens acima da referência custam a mais que a mediana
 * regional, somando (preço homologado − mediana) × quantidade licitada. É estimativa de comparação, não
 * prejuízo comprovado; item sem quantidade na fonte fica fora e o texto diz quantos.
 */
export function PriceExcessHighlight({
  summary,
  year,
  agency,
}: {
  summary: PriceExcessSummary;
  year?: number;
  agency?: keyof typeof AGENCY_GROUP_LABEL;
}) {
  const { excess, paid, counted, missingQuantity, years } = summary;
  const total = counted + missingQuantity;
  if (total === 0) return null;
  const period = year
    ? `Licitações de ${year}`
    : years.length === 0
      ? "Todos os anos"
      : years.length === 1
        ? `Licitações de ${years[0]}`
        : `Licitações de ${years[0]} a ${years[years.length - 1]}`;
  const who = agency ? AGENCY_GROUP_LABEL[agency] : "Prefeitura e Câmara";
  const itemWord = (n: number) => (n === 1 ? "item" : "itens");

  return (
    <section aria-labelledby="custo-a-mais" data-reveal className="panel p-5 sm:p-10">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-danger">
          <TriangleAlert className="size-4" aria-hidden="true" />
          Estimativa
        </span>
        <span aria-hidden="true">·</span>
        <span>{period}</span>
        <span aria-hidden="true">·</span>
        <span>{who}</span>
      </p>
      <h2
        id="custo-a-mais"
        className="mt-4 max-w-[30ch] text-balance text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-[2rem]"
      >
        Quanto essas compras podem custar a mais aos cofres de Gravataí
      </h2>
      {counted > 0 ? (
        <>
          <p className="fit-box mt-6">
            <span className="figure fit-figure block font-semibold leading-none text-danger [--fit-cqi:13cqi] [--fit-max:3rem] sm:[--fit-max:4.5rem]">
              {formatTotal(excess)}
            </span>
            <span className="mt-3 block max-w-[52ch] text-pretty text-[1.0625rem] leading-relaxed">
              acima do que custariam os mesmos itens pela mediana paga por outros órgãos do RS.
            </span>
          </p>
          <dl className="mt-8 grid gap-x-10 gap-y-4 border-t border-foreground/10 pt-6 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Valor homologado desses itens</dt>
              <dd className="figure mt-1 text-xl font-semibold">{formatTotal(paid)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pela mediana do RS seria</dt>
              <dd className="figure mt-1 text-xl font-semibold">{formatTotal(paid - excess)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Itens na conta</dt>
              <dd className="figure mt-1 text-xl font-semibold">
                {counted.toLocaleString("pt-BR")} de {total.toLocaleString("pt-BR")}
              </dd>
            </div>
          </dl>
          <p className="mt-6 text-sm leading-relaxed">
            <strong className="font-medium">Como calculamos:</strong> (preço pago em Gravataí −
            mediana do RS) × quantidade da licitação,{" "}
            {counted === 1
              ? "no item acima da referência que tem quantidade informada."
              : `somado nos ${counted.toLocaleString("pt-BR")} itens acima da referência que têm quantidade informada.`}
          </p>
        </>
      ) : (
        <p className="mt-4 max-w-[60ch] text-pretty leading-relaxed">
          Ainda não dá para estimar o valor:{" "}
          {total === 1
            ? "o item acima da referência não tem quantidade informada na fonte."
            : "os itens acima da referência não têm quantidade informada na fonte."}
        </p>
      )}
      {counted > 0 && missingQuantity > 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {missingQuantity.toLocaleString("pt-BR")} {itemWord(missingQuantity)} acima da referência{" "}
          {missingQuantity === 1 ? "não tem" : "não têm"} quantidade na fonte e{" "}
          {missingQuantity === 1 ? "ficou" : "ficaram"} fora da soma.
        </p>
      )}
      <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
        É uma comparação com a mediana regional, não um prejuízo comprovado nem indício de
        irregularidade. A quantidade é a da licitação: em registro de preços, nem tudo é
        necessariamente comprado, e o gasto real pode ser menor.
      </p>
      <p className="mt-5 flex flex-wrap gap-2 text-sm">
        <a
          href="#itens"
          className="press inline-flex h-11 items-center rounded-full bg-foreground px-5 font-medium text-background"
        >
          Ver os itens
        </a>
        <a
          href="#metodologia"
          className="press inline-flex h-11 items-center rounded-full border border-foreground/20 px-5 font-medium"
        >
          Como calculamos
        </a>
      </p>
    </section>
  );
}
