import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import {
  DCA_TAXES,
  TAX_CHECKED_AT,
  dcaTax,
  formatBRL,
  formatDay,
  type Cents,
  type DcaTax,
  type TaxSource,
} from "@g360/shared";
import { formatShortBRL } from "@/components/home/hero";
import { OfficialDataNote } from "@/components/procurement";
import { listDca } from "@/lib/budget";

/** Reais a partir de centavos. */
export const reais = (c: Cents) => formatBRL(Number(c) / 100);

/** Data "2027-01-20" → "20 de janeiro de 2027". */
export const longDay = (iso: string) => formatDay(new Date(`${iso}T00:00:00Z`));
export const shortDay = (iso: string) =>
  formatDay(new Date(`${iso}T00:00:00Z`), { day: "2-digit", month: "2-digit", year: "numeric" });

/** "Entenda em 30 segundos": perguntas e respostas curtas, no mesmo desenho do projeto de lei. */
export function QuickAnswers({
  id,
  title = "Entenda em 30 segundos",
  rows,
  footer,
}: {
  id: string;
  title?: string;
  rows: { q: string; a: ReactNode }[];
  footer?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-reveal
      className="rounded-[2rem] border border-border bg-surface"
    >
      <div className="p-5 pb-2 sm:p-8 sm:pb-3">
        <h2 id={id} className="section-title">
          {title}
        </h2>
      </div>
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div
            key={r.q}
            className="grid grid-cols-1 gap-1.5 px-5 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6 sm:px-8 sm:py-5"
          >
            <dt className="font-semibold">{r.q}</dt>
            <dd className="text-pretty leading-relaxed">{r.a}</dd>
          </div>
        ))}
      </dl>
      {footer && (
        <div className="border-t border-border px-5 py-3 text-xs text-muted-foreground sm:px-8">
          {footer}
        </div>
      )}
    </section>
  );
}

/** Link externo em texto corrido. */
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent-strong underline underline-offset-4"
    >
      {children}
      <ExternalLink className="ml-0.5 inline size-3.5 align-[-0.125em]" aria-hidden="true" />
    </a>
  );
}

/** Rodapé com as normas usadas na página e a data da conferência. */
export function TaxSources({ sources, extra }: { sources: TaxSource[]; extra?: ReactNode }) {
  return (
    <section aria-labelledby="fontes" className="panel space-y-3 p-6 sm:p-8">
      <h2 id="fontes" className="text-lg font-semibold tracking-[-0.02em]">
        De onde vêm estes números
      </h2>
      <ul className="space-y-2 text-sm">
        {sources.map((s) => (
          <li key={s.url}>
            <Ext href={s.url}>{s.label}</Ext>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Textos lidos no Portal de Legislação oficial do Município em{" "}
        {formatDay(new Date(`${TAX_CHECKED_AT}T00:00:00Z`))}. A explicação em linguagem simples é
        nossa; em caso de dúvida, vale o texto da lei e o carnê ou a guia emitida pela Prefeitura.
        {extra}
      </p>
    </section>
  );
}

/**
 * Arrecadação do imposto por ano, como a Prefeitura informou ao Tesouro Nacional (DCA, Anexo I-C).
 * Sem dado coletado, diz isso em vez de mostrar número.
 */
export async function TaxRevenue({ tax, id }: { tax: DcaTax; id: string }) {
  const docs = await listDca().catch(() => []);
  const rows = docs
    .map((d) => ({ d, line: dcaTax(d.rows, tax) }))
    .filter((r) => r.line && r.line.bruta !== null);
  const latest = rows[0];
  const label = DCA_TAXES[tax].label;
  const hasDeductions = rows.some((r) => r.line!.deducoes.length > 0);

  return (
    <section aria-labelledby={id} className="space-y-6">
      <div className="max-w-2xl" data-reveal>
        <p className="pill">Arrecadação</p>
        <h2 id={id} className="display-2 mt-5">
          Quanto a cidade arrecada
        </h2>
        <p className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground">
          O que entrou no caixa da Prefeitura com o {label} a cada ano, segundo a prestação de
          contas enviada ao Tesouro Nacional.
        </p>
      </div>
      {!latest ? (
        <p className="panel max-w-2xl p-6 text-pretty leading-relaxed text-muted-foreground sm:p-8">
          A prestação de contas anual (DCA) ainda não foi coletada do Tesouro Nacional. Preferimos
          deixar este espaço vazio a mostrar um número sem conferência.
        </p>
      ) : (
        <>
          <div className="stat-row">
            <div>
              <p className="text-sm text-muted-foreground">
                {label} em {latest.d.exercicio}
              </p>
              <p className="stat-value">
                <data value={latest.line!.bruta!} title={formatBRL(latest.line!.bruta!)}>
                  {formatShortBRL(latest.line!.bruta!)}
                </data>
              </p>
            </div>
            {rows[1] && (
              <div>
                <p className="text-sm text-muted-foreground">Em {rows[1].d.exercicio}</p>
                <p className="stat-value">
                  <data value={rows[1].line!.bruta!} title={formatBRL(rows[1].line!.bruta!)}>
                    {formatShortBRL(rows[1].line!.bruta!)}
                  </data>
                </p>
              </div>
            )}
          </div>
          <div
            role="region"
            aria-label={`Arrecadação do ${label} por ano`}
            tabIndex={0}
            className="data-frame"
          >
            <table className="w-full min-w-[480px] text-sm">
              <thead className="data-head text-left">
                <tr>
                  <th scope="col" className="p-3">
                    Ano
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Arrecadado (bruto)
                  </th>
                  {hasDeductions && (
                    <th scope="col" className="p-3 text-right">
                      Deduções informadas
                    </th>
                  )}
                  <th scope="col" className="p-3">
                    Fonte
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(({ d, line }) => (
                  <tr key={d.exercicio}>
                    <th scope="row" className="p-3 text-left font-medium">
                      {d.exercicio}
                    </th>
                    <td className="p-3 text-right tabular-nums">{formatBRL(line!.bruta!)}</td>
                    {hasDeductions && (
                      <td className="p-3 text-right tabular-nums">
                        {line!.deducoes.length
                          ? line!.deducoes.map((x) => (
                              <span key={x.coluna} className="block">
                                {formatBRL(x.valor)}{" "}
                                <span className="text-xs text-muted-foreground">({x.coluna})</span>
                              </span>
                            ))
                          : "—"}
                      </td>
                    )}
                    <td className="p-3">
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-accent-strong underline underline-offset-2"
                      >
                        DCA {d.exercicio}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Conta “{DCA_TAXES[tax].name}” no Anexo I-C da Declaração de Contas Anuais. Valores
            nominais (sem correção pela inflação), exatamente como enviados pela Prefeitura. Não
            descontamos as deduções: quando existem, aparecem separadas, como na fonte.
          </p>
          <OfficialDataNote
            source="SICONFI (Tesouro Nacional)"
            collectedAt={latest.d.collectedAt}
          />
        </>
      )}
    </section>
  );
}

/** Título de seção da página de imposto: selo, título grande e uma linha de apoio. */
export function TaxSection({
  id,
  label,
  title,
  children,
  description,
}: {
  id: string;
  label: string;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-6">
      <div className="max-w-2xl" data-reveal>
        <p className="pill">{label}</p>
        <h2 id={id} className="display-2 mt-5">
          {title}
        </h2>
        {description && (
          <div className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
