import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { SPLIT } from "@/components/home/split";

/**
 * Padrão das páginas internas, o mesmo da inicial: em telas largas (≥ xl), título e explicação da
 * seção à esquerda (presos ao rolar) e o conteúdo na coluna larga da direita, separados por um fio
 * escuro. Abaixo de 80rem, tudo empilha como sempre. Use dentro de `PageBody`.
 */
export function PageSection({
  id,
  label,
  title,
  description,
  action,
  aside,
  children,
  className,
  anchor,
}: {
  id: string;
  /** id da seção (alvo de link com #), com folga para o cabeçalho fixo. */
  anchor?: string;
  /** Rótulo curto em fonte mono acima do título (opcional). */
  label?: string;
  title: ReactNode;
  description?: ReactNode;
  /** Link de "ver tudo" abaixo da explicação. */
  action?: { href: string; label: string };
  /** Conteúdo extra na coluna da esquerda (ex.: filtros, notas de fonte). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      id={anchor}
      className={`${SPLIT} ${anchor ? "scroll-mt-24" : ""} ${className ?? ""}`}
    >
      <div className="min-w-0">
        <div className="xl:sticky xl:top-28">
          {label && <p className="label-mono text-muted-foreground">{label}</p>}
          <h2 id={id} className={`section-title ${label ? "mt-3" : ""}`}>
            {title}
          </h2>
          {description && (
            <div className="mt-3 max-w-2xl text-pretty leading-relaxed text-muted-foreground xl:max-w-md">
              {description}
            </div>
          )}
          {action && (
            <Link
              href={action.href}
              className="press group mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium transition-colors hover:border-foreground/25"
            >
              {action.label}
              <ArrowRight
                className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          )}
          {aside && <div className="mt-6 space-y-4">{aside}</div>}
        </div>
      </div>
      <div className="mt-6 min-w-0 space-y-4 sm:mt-8 xl:mt-0">{children}</div>
    </section>
  );
}

/**
 * Corpo das páginas internas: largura da inicial e espaço entre seções. Seções em `PageSection`
 * ganham o fio superior a partir de xl; abaixo disso, ficam empilhadas com espaço generoso.
 */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`container-page space-y-14 py-10 sm:space-y-20 sm:py-14 ${className ?? ""}`}>
      {children}
    </div>
  );
}

/**
 * Páginas de lista (licitações, contratos, projetos…): à esquerda, contagem e filtros presos ao
 * rolar; à direita, a lista. Abaixo de 80rem os filtros voltam para cima da lista.
 * Os formulários de filtro na coluna estreita viram uma pilha (um campo por linha).
 */
export function ListLayout({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] xl:gap-x-20 2xl:gap-x-28">
      <div className="min-w-0">
        <div className="space-y-6 xl:sticky xl:top-28 xl:[&_form]:flex-col xl:[&_form]:items-stretch xl:[&_form]:p-4 xl:[&_form>*]:flex-none xl:[&_form_input]:w-full xl:[&_form_select]:w-full xl:[&_form_button]:w-full">
          {aside}
        </div>
      </div>
      <div className="mt-8 min-w-0 xl:mt-0">{children}</div>
    </div>
  );
}

/**
 * Páginas de texto (sobre, termos, privacidade, metodologia): índice "Nesta página" à esquerda em
 * telas largas e o texto com largura de leitura confortável à direita.
 */
export function ProseLayout({
  toc,
  children,
}: {
  toc?: { id: string; label: string }[];
  children: ReactNode;
}) {
  return (
    <div className="container-page py-10 sm:py-14">
      <div className={SPLIT_PROSE}>
        <nav aria-label="Nesta página" className="hidden xl:block">
          {toc && toc.length > 0 && (
            <div className="sticky top-28">
              <p className="label-mono text-muted-foreground">Nesta página</p>
              <ol className="mt-4 space-y-2.5 border-l border-border">
                {toc.map((t) => (
                  <li key={t.id}>
                    <a
                      href={`#${t.id}`}
                      className="-ml-px block border-l border-transparent pl-4 text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                    >
                      {t.label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </nav>
        <div className="min-w-0 max-w-3xl space-y-4 text-base leading-relaxed [&_a]:text-accent-strong [&_a]:underline [&_h2]:mt-10 [&_h2]:scroll-mt-28 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:ml-5 [&_li]:list-disc [&_p]:text-foreground/90 [&_ul]:space-y-1 xl:text-[1.0625rem]">
          {children}
        </div>
      </div>
    </div>
  );
}

const SPLIT_PROSE =
  "xl:grid xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] xl:gap-x-20 2xl:gap-x-28 xl:border-t xl:border-foreground/80 xl:pt-10";

/**
 * Linha alinhada às colunas das seções, sem o fio: rótulo curto à esquerda e conteúdo na coluna
 * larga (filtro de período, nota de fonte). Abaixo de 80rem, empilha.
 */
export function PageRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] xl:items-center xl:gap-x-20 2xl:gap-x-28">
      <div className="min-w-0">
        {label && <p className="label-mono mb-3 text-muted-foreground xl:mb-0">{label}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Contagem de resultados no topo da coluna de filtros: número grande e detalhe abaixo. */
export function ResultCount({
  value,
  noun,
  detail,
}: {
  value: number;
  noun: string;
  detail?: ReactNode;
}) {
  return (
    <div role="status" aria-live="polite">
      <p className="label-mono text-muted-foreground">Resultado</p>
      <p className="section-title mt-2">
        <span className="figure">{value.toLocaleString("pt-BR")}</span> {noun}
      </p>
      {detail && <p className="mt-2 text-sm text-muted-foreground">{detail}</p>}
    </div>
  );
}
