import Link from "next/link";
import { Badge, Card, CardContent } from "@g360/ui";
import {
  ATTENTION_DISCLAIMER,
  formatBRL,
  formatDateTime,
  formatDay,
  type AttentionFlag,
} from "@g360/shared";
import { Database } from "lucide-react";

/** Indicadores de atenção com o critério visível (detalhes nativos, acessíveis por teclado). */
export function AttentionFlags({
  flags,
  detailed = false,
}: {
  flags: AttentionFlag[];
  detailed?: boolean;
}) {
  if (flags.length === 0) return null;
  if (!detailed) {
    return (
      <span className="flex flex-wrap gap-1">
        {flags.map((f) => (
          <Badge key={f.key} tone="warning">
            {f.label}
          </Badge>
        ))}
      </span>
    );
  }
  return (
    <section aria-labelledby="atencao" className="space-y-2 border-l-2 border-warning pl-4">
      <h2 id="atencao" className="font-semibold">
        Indicadores de atenção
      </h2>
      <ul className="space-y-2">
        {flags.map((f) => (
          <li key={f.key} className="text-sm">
            <Badge tone="warning">{f.label}</Badge>
            <span className="mt-1 block text-muted-foreground">{f.criterion}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{ATTENTION_DISCLAIMER}</p>
    </section>
  );
}

/** Nota de procedência de dado coletado automaticamente de fonte oficial. */
export function OfficialDataNote({ source, collectedAt }: { source: string; collectedAt: Date }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Database className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Dado oficial do {source}, coletado automaticamente em {formatDateTime(collectedAt)}. Pode
        haver atraso em relação à publicação na origem.{" "}
        <Link href="/metodologia" className="underline">
          Como coletamos
        </Link>
      </span>
    </p>
  );
}

/** Estado vazio de dados coletados automaticamente (ainda não houve coleta). */
export function AwaitingCollection({ what, source }: { what: string; source: string }) {
  return (
    <Card className="rounded-none border-0 border-t border-border bg-transparent">
      <CardContent className="max-w-2xl space-y-3 px-0 pb-0 pt-8">
        <h2 className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
          Ainda não há {what} coletados
        </h2>
        <p className="text-muted-foreground">
          Estes dados vêm do {source}, por coleta automática. A coleta é ligada depois de um teste
          com a fonte real. Até lá, preferimos deixar a página vazia a mostrar dados sem
          conferência.
        </p>
        <p className="text-sm">
          <Link href="/fontes" className="text-accent-strong underline">
            Ver a situação das fontes
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function Pager({
  page,
  pages,
  href,
  noun,
}: {
  page: number;
  pages: number;
  href: (p: number) => string;
  noun: string;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={`Páginas de ${noun}`} className="flex items-center gap-3 text-sm">
      {page > 1 && (
        <Link
          href={href(page - 1)}
          className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 font-medium transition-colors hover:bg-muted"
        >
          ← Anteriores
        </Link>
      )}
      <span className="text-muted-foreground">
        Página {page} de {pages}
      </span>
      {page < pages && (
        <Link
          href={href(page + 1)}
          className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 font-medium transition-colors hover:bg-muted"
        >
          Próximos →
        </Link>
      )}
    </nav>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

export const AGENCY_GROUP_LABEL = {
  prefeitura: "Prefeitura e demais órgãos do município",
  camara: "Câmara Municipal",
} as const;

/** Filtro de órgão das listas de licitações e contratos. */
export function AgencySelect({ value, className }: { value?: string; className?: string }) {
  return (
    <>
      <label htmlFor="orgao" className="sr-only">
        Órgão
      </label>
      <select id="orgao" name="orgao" defaultValue={value ?? ""} className={className}>
        <option value="">Todos os órgãos</option>
        <option value="prefeitura">{AGENCY_GROUP_LABEL.prefeitura}</option>
        <option value="camara">{AGENCY_GROUP_LABEL.camara}</option>
      </select>
    </>
  );
}

/** Aviso do recorte "desde" (vem das páginas do prefeito e dos vereadores), com saída. */
export function SinceNote({ since, clearHref }: { since: string; clearHref: string }) {
  return (
    <p className="text-sm text-muted-foreground">
      Mostrando registros desde {formatDay(new Date(`${since}T00:00:00Z`))}.{" "}
      <Link href={clearHref} className="underline">
        Ver todos os períodos
      </Link>
    </p>
  );
}

/**
 * Contratações do órgão durante o mandato atual. O vínculo é órgão + período: os números são do
 * órgão, não de uma pessoa, e o texto diz isso.
 */
export function MandateContracting({
  data,
}: {
  data: {
    agency: "prefeitura" | "camara";
    since: string;
    contracts: number;
    contractsValue: number | null;
    procurements: number;
  } | null;
}) {
  if (!data || (data.contracts === 0 && data.procurements === 0)) return null;
  const camara = data.agency === "camara";
  const qs = `orgao=${data.agency}&desde=${data.since}`;
  const day = formatDay(new Date(`${data.since}T00:00:00Z`));
  return (
    <section aria-labelledby="contratacoes-mandato" className="space-y-4">
      <div className="max-w-2xl space-y-1.5">
        <h2 id="contratacoes-mandato" className="section-title">
          {camara ? "Contratações da Câmara nesta legislatura" : "Contratações neste mandato"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {camara
            ? `O que a Câmara Municipal publicou desde ${day}, início dos mandatos em exercício.`
            : `O que a Prefeitura e os demais órgãos do município, exceto a Câmara, publicaram desde ${day}, início do mandato atual.`}
        </p>
      </div>
      <dl className="fact-row">
        <div>
          <dt className="text-sm text-muted-foreground">Contratos assinados</dt>
          <dd className="stat-value">{data.contracts.toLocaleString("pt-BR")}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Valor dos contratos</dt>
          <dd className="stat-value">
            {data.contractsValue !== null ? formatBRL(data.contractsValue) : "Não informado"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Licitações e contratações diretas</dt>
          <dd className="stat-value">{data.procurements.toLocaleString("pt-BR")}</dd>
        </div>
      </dl>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={`/contratos?${qs}`} className="font-medium text-accent-strong hover:underline">
          Ver os contratos
        </Link>
        <Link href={`/licitacoes?${qs}`} className="font-medium text-accent-strong hover:underline">
          Ver as licitações
        </Link>
      </p>
      <p className="max-w-2xl text-xs text-muted-foreground">
        Soma do que está publicado no PNCP e no LicitaCon (TCE-RS). Os contratos são firmados pelos
        órgãos: o total é do órgão no período e não indica responsabilidade individual de nenhum
        agente público.{" "}
        <Link href="/metodologia" className="underline">
          Como coletamos
        </Link>
      </p>
    </section>
  );
}
