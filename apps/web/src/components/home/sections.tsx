import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { formatBRL, formatDay, revenueSources, type RevenueLine } from "@g360/shared";
import { formatShortBRL } from "./hero";
import { formatPercent } from "@/components/rreo";
import { SPLIT } from "./split";
import { UPDATE_CATEGORY, type UpdateItem } from "@/lib/updates";
import type { HomeFigure } from "@/lib/budget";

/**
 * Seção da inicial em duas colunas (editorial): selo, título, descrição e ação à esquerda, presos ao
 * rolar; o conteúdo ocupa a coluna larga da direita. Abaixo de 80rem, empilha como antes.
 */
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
      <div className={SPLIT}>
        <div>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 xl:sticky xl:top-28 xl:block">
            <div data-reveal className="max-w-2xl">
              <p className="label-mono text-muted-foreground">{label}</p>
              <h2 id={id} className="display-2 mt-3">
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
                className="press group inline-flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-5 text-[0.9375rem] font-medium transition-colors hover:border-foreground/25 xl:mt-8"
              >
                {action.label}
                <ArrowRight
                  className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        </div>
        <div className="mt-8 min-w-0 sm:mt-12 xl:mt-0">{children}</div>
      </div>
    </section>
  );
}

const sentence = (s: string) =>
  s === s.toLocaleUpperCase("pt-BR") ? s.charAt(0) + s.slice(1).toLocaleLowerCase("pt-BR") : s;

/** De onde vem o dinheiro: grupos de receita do relatório, com arrecadado sobre previsto. */
export function RevenueBars({ lines }: { lines: RevenueLine[] }) {
  // Grupos do relatório, sem as linhas de total e subtotal (evita repetir o mesmo valor).
  const groups = revenueSources(lines);
  const max = Math.max(...groups.map((g) => Math.max(g.previsto ?? 0, g.arrecadado ?? 0)), 1);
  if (groups.length === 0) return null;
  return (
    <ul data-stagger className="divide-y divide-border border-y border-border">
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
    <ol data-stagger className="border-y border-border">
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

/**
 * "Contas da cidade": quatro números oficiais lado a lado, separados por fios finos (sem caixas). Cada um leva à
 * página do assunto e mostra o relatório de origem. Sem número na fonte, o item simplesmente não aparece.
 */
export function HomeFigures({ figures }: { figures: HomeFigure[] }) {
  if (figures.length === 0) return null;
  return (
    <ul
      data-stagger
      aria-label="Contas da cidade"
      className="mt-10 grid grid-cols-1 border-y border-border sm:grid-cols-2"
    >
      {figures.map((f, i) => (
        <li
          key={f.key}
          className={[
            "flex flex-col gap-2 py-6",
            i > 0 ? "border-t border-border" : "",
            // Duas colunas: a primeira linha não tem fio em cima; a coluna da direita ganha fio à esquerda.
            "sm:border-t-0 sm:[&:nth-child(n+3)]:border-t",
            i % 2 === 1 ? "sm:border-l sm:pl-8" : "sm:pr-8",
          ].join(" ")}
        >
          <p className="label-mono text-muted-foreground">{f.label}</p>
          <p className="figure text-3xl sm:text-4xl">
            <data value={f.value} title={formatBRL(f.value)}>
              {formatShortBRL(f.value)}
            </data>
          </p>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{f.detail}</p>
          <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm">
            <Link
              href={f.href}
              aria-label={`Ver detalhes: ${f.label}`}
              className="press inline-flex min-h-11 items-center gap-1.5 font-medium text-accent-strong hover:underline"
            >
              Ver detalhes
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a
              href={f.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground"
            >
              Fonte: {f.source.label}
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          </p>
        </li>
      ))}
    </ul>
  );
}
