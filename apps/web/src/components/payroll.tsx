import { Fragment } from "react";
import {
  formatBRL,
  timesOf,
  type LegalSource,
  type PayReference,
  type PayrollCost,
} from "@g360/shared";
import { formatShortBRL } from "@/components/home/hero";

const num1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const formatTimes = (v: number) => `${num1.format(v)}×`;

/** "R$ 2.879,66 a R$ 12.141,26" ou o valor único. */
export function payRange(p: PayReference) {
  return p.min === p.max ? formatBRL(p.min) : `${formatBRL(p.min)} a ${formatBRL(p.max)}`;
}

export function SourceLinks({ sources }: { sources: LegalSource[] }) {
  return (
    <>
      {sources.map((s, i) => (
        <Fragment key={s.url}>
          {i > 0 && " · "}
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-foreground/20 underline-offset-4 hover:decoration-foreground"
          >
            {s.label}
          </a>
        </Fragment>
      ))}
    </>
  );
}

/**
 * Barras horizontais por cargo, na mesma escala (o maior valor ocupa a linha toda). Cargos com faixa mostram a
 * faixa inteira: trecho claro do menor ao maior valor, com o menor valor marcado.
 */
export function RoleBars({
  roles,
  base,
  showSources = true,
}: {
  roles: PayReference[];
  /** Referência para o "x vezes" (vencimento inicial do professor). */
  base?: PayReference;
  showSources?: boolean;
}) {
  const max = Math.max(...roles.map((r) => r.max), 1);
  return (
    <ul data-stagger className="panel divide-y divide-border px-6 py-2 sm:px-10 sm:py-4">
      {roles.map((r) => {
        const times = base && r.id !== base.id ? timesOf(r.min, base.min) : null;
        const range = r.min !== r.max;
        return (
          <li key={r.id} className="py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="text-[0.9375rem] font-medium sm:text-base">{r.role}</p>
              <p className="figure text-xl sm:text-2xl">
                {range ? (
                  <>
                    <data value={r.min}>{formatShortBRL(r.min)}</data>
                    <span className="text-muted-foreground"> a </span>
                    <data value={r.max}>{formatShortBRL(r.max)}</data>
                  </>
                ) : (
                  <data value={r.min} title={formatBRL(r.min)}>
                    {formatBRL(r.min)}
                  </data>
                )}
              </p>
            </div>
            <div className="relative mt-3 h-2" aria-hidden="true">
              <div className="absolute inset-0 rounded-full bg-foreground/[0.06]" />
              {range && (
                <div
                  className="absolute inset-y-0 rounded-full bg-accent-strong/30"
                  style={{ left: 0, width: `${(r.max / max) * 100}%` }}
                />
              )}
              <div
                data-grow
                className={`absolute inset-y-0 left-0 rounded-full ${
                  r.group === "professor" ? "bg-success" : "bg-accent-strong"
                }`}
                style={{ width: `${(r.min / max) * 100}%` }}
              />
            </div>
            <p className="mt-2.5 text-pretty text-sm leading-relaxed text-muted-foreground">
              {r.note}
              {range && (
                <>
                  {" "}
                  Menor valor: {formatBRL(r.min)}; maior: {formatBRL(r.max)}.
                </>
              )}
              {times !== null && (
                <>
                  {" "}
                  <span className="font-medium text-foreground">
                    {range ? "O menor valor equivale" : "Equivale"} a {formatTimes(times)} o
                    vencimento inicial do professor.
                  </span>
                </>
              )}
            </p>
            {r.calculation && (
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Conta: {r.calculation}
              </p>
            )}
            {showSources && (
              <p className="label-mono mt-2 text-muted-foreground">
                Fonte: <SourceLinks sources={r.sources} />
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Divisão do custo de um órgão: ativos (com os encargos patronais), aposentados e pensionistas e o restante da
 * despesa bruta do relatório (terceirização que substitui servidor, despesa não executada no orçamento).
 */
export function CostSplit({ cost }: { cost: PayrollCost }) {
  const rest = cost.total12 - (cost.ativo ?? 0) - (cost.inativos ?? 0);
  const parts = [
    { label: "Servidores ativos (com encargos)", value: cost.ativo, tone: "bg-accent-strong" },
    { label: "Aposentados e pensionistas", value: cost.inativos, tone: "bg-foreground/40" },
    {
      label: "Outras despesas de pessoal do relatório",
      value: rest > 1 ? rest : null,
      tone: "bg-foreground/15",
    },
  ].filter((p): p is { label: string; value: number; tone: string } => (p.value ?? 0) > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return null;
  return (
    <div>
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={parts
          .map((p) => `${p.label}: ${Math.round((p.value / total) * 100)}%`)
          .join("; ")}
      >
        {parts.map((p) => (
          <div key={p.label} className={p.tone} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {parts.map((p, i) => (
          <Fragment key={p.label}>
            <li className="flex items-baseline justify-between gap-4">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className={`size-2 shrink-0 rounded-full ${p.tone}`} aria-hidden="true" />
                {p.label}
              </span>
              <span className="shrink-0 tabular-nums">{formatShortBRL(p.value / 12)}/mês</span>
            </li>
            {i === 0 && cost.encargos !== null && (
              <li className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground">
                <span className="pl-4">dos quais contribuição patronal à previdência</span>
                <span className="shrink-0 tabular-nums">
                  {formatShortBRL(cost.encargos / 12)}/mês
                </span>
              </li>
            )}
          </Fragment>
        ))}
      </ul>
    </div>
  );
}

/** Destaque da inicial: custo mensal da folha e quatro cargos lado a lado. */
export function PayrollTeaser({
  monthly,
  label,
  roles,
  base,
}: {
  monthly: number | null;
  /** "Prefeitura + Câmara · 12 meses até dezembro de 2025". */
  label: string | null;
  roles: PayReference[];
  base: PayReference;
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
      <div className="relative isolate flex flex-col justify-between overflow-hidden rounded-[2rem] border border-border p-6 sm:p-10">
        <div className="mesh -z-10 opacity-70" aria-hidden="true" />
        {monthly !== null && label ? (
          <div>
            <p className="label-mono text-muted-foreground">Custo da folha por mês</p>
            <p className="mt-3 text-[3rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-[4.5rem]">
              <data value={monthly} title={formatBRL(monthly)}>
                {formatShortBRL(monthly)}
              </data>
            </p>
            <p className="mt-3 text-sm text-muted-foreground">{label}</p>
          </div>
        ) : (
          <p className="text-pretty leading-relaxed text-muted-foreground">
            O custo total com pessoal aparece aqui assim que o relatório oficial (RGF) for coletado.
          </p>
        )}
        <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
          Salários, encargos, aposentadorias e pensões. Média de 12 meses (RGF, Tesouro Nacional).
        </p>
      </div>
      <ul
        data-stagger
        className="grid gap-px overflow-hidden rounded-[2rem] border border-border bg-border sm:grid-cols-2"
      >
        {roles.map((r) => {
          return (
            <li key={r.id} className="bg-surface p-6 sm:p-8">
              <p className="label-mono text-muted-foreground">
                {r.id === "professor" ? "Professor (20 h)" : r.role}
              </p>
              <p className="figure mt-3 text-3xl sm:text-4xl">
                {r.min === r.max ? (
                  <data value={r.min} title={formatBRL(r.min)}>
                    {formatShortBRL(r.min)}
                  </data>
                ) : (
                  <>
                    <data value={r.min} title={formatBRL(r.min)}>
                      {formatShortBRL(r.min).replace(/\s*mil$/, "")}
                    </data>
                    <span className="text-muted-foreground"> a </span>
                    <data value={r.max} title={formatBRL(r.max)}>
                      {formatShortBRL(r.max).replace(/^R\$\s*/, "")}
                    </data>
                  </>
                )}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {r.id === base.id
                  ? "As comparações usam o valor inicial"
                  : r.min === r.max
                    ? `${formatTimes(timesOf(r.min, base.min) ?? 0)} o professor`
                    : `${formatTimes(timesOf(r.min, base.min) ?? 0)} a ${formatTimes(timesOf(r.max, base.min) ?? 0)} o professor`}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
