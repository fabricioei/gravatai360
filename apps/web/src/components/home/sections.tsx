import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { formatBRL, formatDay, type RevenueLine } from "@g360/shared";
import { IndexList } from "@/components/index-list";
import { formatShortBRL } from "./hero";
import { formatPercent } from "@/components/rreo";
import { SHORTCUTS } from "@/lib/site";
import { UPDATE_CATEGORY, type UpdateItem } from "@/lib/updates";

/** Seção da inicial: selo, título grande e descrição à esquerda, ação em pílula à direita e o conteúdo abaixo. */
export function HomeSection({
  id,
  label,
  title,
  description,
  action,
  children,
}: {
  id: string;
  /** Mantido por compatibilidade; a numeração não aparece mais. */
  index?: string;
  label: string;
  title: string;
  description?: ReactNode;
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="container-page mt-24 sm:mt-36" aria-labelledby={id}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div data-reveal className="max-w-2xl">
          <p className="pill">{label}</p>
          <h2 id={id} className="display-2 mt-5">
            {title}
          </h2>
          {description && (
            <p className="mt-4 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {action && (
          <Link
            href={action.href}
            className="press group inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-5 text-[0.9375rem] font-medium transition-colors hover:border-foreground/25"
          >
            {action.label}
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        )}
      </div>
      <div className="mt-8 sm:mt-12">{children}</div>
    </section>
  );
}

/** Índice do portal: linhas numeradas em vez de uma grade de cartões. */
export function HomeIndex() {
  return (
    <section className="container-page mt-16 sm:mt-20" aria-labelledby="atalhos">
      <h2 id="atalhos" className="section-title mb-6">
        Mais atalhos
      </h2>
      <IndexList
        items={SHORTCUTS.map((s) => ({ href: s.href, title: s.label, text: s.description }))}
      />
    </section>
  );
}

const sentence = (s: string) =>
  s === s.toLocaleUpperCase("pt-BR") ? s.charAt(0) + s.slice(1).toLocaleLowerCase("pt-BR") : s;

const AGGREGATE = /^RECEITAS (CORRENTES|DE CAPITAL)\b/i;

/** De onde vem o dinheiro: grupos de receita do relatório, com arrecadado sobre previsto. */
export function RevenueBars({ lines }: { lines: RevenueLine[] }) {
  // Grupos do relatório, sem as duas linhas que somam os demais (evita contar em dobro).
  const level1 = lines.filter((l) => l.level === 1 && (l.arrecadado ?? 0) > 0);
  const detailed = level1.filter((l) => !AGGREGATE.test(l.conta));
  const groups = (detailed.length > 0 ? detailed : level1)
    .sort((a, b) => (b.arrecadado ?? 0) - (a.arrecadado ?? 0))
    .slice(0, 5);
  const max = Math.max(...groups.map((g) => Math.max(g.previsto ?? 0, g.arrecadado ?? 0)), 1);
  if (groups.length === 0) return null;
  return (
    <ul data-stagger className="panel divide-y divide-border px-6 py-2 sm:px-10 sm:py-4">
      {groups.map((g) => (
        <li key={`${g.codConta}|${g.conta}`} className="py-6">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-pretty text-[0.9375rem] font-medium sm:text-base">
              {sentence(g.conta)}
            </p>
            <p className="figure shrink-0 text-xl sm:text-2xl">
              <data value={g.arrecadado ?? 0} title={formatBRL(g.arrecadado ?? 0)}>
                {formatShortBRL(g.arrecadado ?? 0)}
              </data>
            </p>
          </div>
          {/* Trilha = previsto para o ano; barra = arrecadado até o bimestre. */}
          <div className="relative mt-3 h-2" aria-hidden="true">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-foreground/[0.08]"
              style={{ width: `${((g.previsto ?? 0) / max) * 100}%` }}
            />
            <div
              data-grow
              className="absolute inset-y-0 left-0 rounded-full bg-accent-strong"
              style={{ width: `${((g.arrecadado ?? 0) / max) * 100}%` }}
            />
          </div>
          <p className="label-mono mt-2.5 text-muted-foreground">
            {g.previsto ? (
              <>
                {formatPercent(g.percentual)} de {formatShortBRL(g.previsto)} previstos
              </>
            ) : (
              "Sem previsão no relatório"
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Linha do tempo enxuta: data em coluna fixa, título e categoria. */
export function UpdatesTimeline({ items }: { items: UpdateItem[] }) {
  return (
    <ol data-stagger className="overflow-hidden rounded-3xl border border-border bg-surface">
      {items.map((it) => (
        <li key={it.key} className="border-t border-border first:border-t-0">
          <Link
            href={it.href}
            className="group grid gap-x-6 gap-y-1 px-5 py-5 transition-colors hover:bg-muted sm:px-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[8.5rem_1fr_auto] sm:items-baseline"
          >
            <time
              dateTime={it.date.toISOString()}
              className="label-mono whitespace-nowrap text-muted-foreground"
            >
              {formatDay(it.date, { day: "2-digit", month: "short", year: "numeric" })}
            </time>
            <span className="min-w-0">
              <span className="block text-lg font-medium leading-snug tracking-[-0.015em] underline-offset-4 group-hover:underline">
                {it.title}
              </span>
              {it.summary && (
                <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                  {it.summary}
                </span>
              )}
            </span>
            <span className="text-sm text-muted-foreground">{UPDATE_CATEGORY[it.category]}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
