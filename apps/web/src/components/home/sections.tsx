import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { formatBRL, formatDay, type RevenueLine } from "@g360/shared";
import { formatShortBRL } from "./hero";
import { formatPercent } from "@/components/rreo";
import { SHORTCUTS } from "@/lib/site";
import { UPDATE_CATEGORY, type UpdateItem } from "@/lib/updates";

/** Seção editorial: número e rótulo numa coluna estreita, título grande e conteúdo ao lado. */
export function HomeSection({
  id,
  index,
  label,
  title,
  description,
  action,
  children,
}: {
  id: string;
  index: string;
  label: string;
  title: string;
  description?: ReactNode;
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="container-page mt-24 sm:mt-36" aria-labelledby={id}>
      <div className="grid gap-x-10 gap-y-8 border-t border-foreground/15 pt-5 lg:grid-cols-12">
        <div className="reveal lg:col-span-4">
          <p className="label-mono flex gap-3 text-muted-foreground">
            <span aria-hidden="true">{index}</span>
            <span>{label}</span>
          </p>
          <h2 id={id} className="display-2 mt-5 sm:mt-8">
            {title}
          </h2>
          {description && (
            <p className="mt-4 max-w-sm text-pretty leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
          {action && (
            <Link
              href={action.href}
              className="group mt-6 inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-medium underline decoration-foreground/25 underline-offset-[6px] transition-colors hover:decoration-accent-strong"
            >
              {action.label}
              <ArrowRight
                className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
        <div className="lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}

/** Índice do portal: linhas numeradas em vez de uma grade de cartões. */
export function HomeIndex() {
  return (
    <section className="container-page mt-16 sm:mt-24" aria-labelledby="atalhos">
      <h2 id="atalhos" className="sr-only">
        Atalhos principais
      </h2>
      <ul className="grid border-t border-foreground/15 sm:grid-cols-2 sm:gap-x-10">
        {SHORTCUTS.map(({ href, label, description }, i) => (
          <li key={href} className="border-b border-border">
            <Link
              href={href}
              className="group flex min-h-16 items-baseline gap-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:py-6"
            >
              <span className="label-mono w-6 shrink-0 text-muted-foreground" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1 transition-transform duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1.5">
                <span className="block text-xl font-medium tracking-[-0.02em] sm:text-2xl">
                  {label}
                </span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                  {description}
                </span>
              </span>
              <ArrowUpRight
                className="size-5 shrink-0 self-center text-muted-foreground transition-[transform,color] duration-300 ease-[var(--ease-out)] group-hover:text-accent-strong [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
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
    <ul className="reveal divide-y divide-border border-b border-border">
      {groups.map((g) => (
        <li key={`${g.codConta}|${g.conta}`} className="py-5 first:pt-0">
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
          <div className="relative mt-3 h-1.5" aria-hidden="true">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-foreground/10"
              style={{ width: `${((g.previsto ?? 0) / max) * 100}%` }}
            />
            <div
              className="grow-x absolute inset-y-0 left-0 rounded-full bg-accent-strong"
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
    <ol className="reveal border-b border-border">
      {items.map((it) => (
        <li key={it.key} className="border-t border-border first:border-t-0">
          <Link
            href={it.href}
            className="group grid gap-x-6 gap-y-1 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[8.5rem_1fr_auto] sm:items-baseline"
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
