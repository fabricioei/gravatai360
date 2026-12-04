import Link from "next/link";
import { Camera, Clock, HandHeart, MapPin, Plus } from "lucide-react";
import { Badge } from "@g360/ui";
import {
  REPORT_CATEGORY,
  REPORT_PERIODS,
  REPORT_STATUS,
  REPORT_STATUS_FILTER,
  REPORT_STATUS_TONE,
  formatDate,
  formatPercent,
  type ReportStatusKey,
} from "@g360/shared";
import { CategoryIcon } from "@/components/report-icon";
import {
  reportAuthor,
  reportUrl,
  type ReportCategoryRow,
  type ReportFilters,
  type ReportListRow,
  type ReportStats,
} from "@/lib/reports";

export const SLOGAN = "Você mostra o problema. A cidade acompanha. Os representantes respondem.";

export function StatusBadge({ status }: { status: ReportStatusKey }) {
  return <Badge tone={REPORT_STATUS_TONE[status]}>{REPORT_STATUS[status]}</Badge>;
}

/** Botão flutuante do celular (acima do menu inferior). No computador, o botão fica no topo. */
export function RegisterFab({ href = "/meu-bairro/novo" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="press fixed right-4 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-base font-semibold text-primary-foreground shadow-[var(--shadow-float)] lg:hidden"
      style={{ bottom: "calc(4rem + env(safe-area-inset-bottom) + 1rem)" }}
    >
      <Plus className="size-5" aria-hidden="true" />
      Registrar um problema
    </Link>
  );
}

/** Tempo legível: "5 h", "2,5 dias". */
export function formatHours(h: number) {
  if (h < 1) return "menos de 1 h";
  if (h < 48) return `${Math.round(h)} h`;
  const days = h / 24;
  return `${days.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`;
}

/**
 * Painel de indicadores. Todos os números vêm do banco no momento da visita; nenhum é estimado.
 */
export function ReportDashboard({ stats }: { stats: ReportStats }) {
  const items: { label: string; value: string; hint: string }[] = [
    {
      label: "Ocorrências registradas",
      value: stats.total.toLocaleString("pt-BR"),
      hint: "Validadas e publicadas",
    },
    {
      label: "Aguardando resposta",
      value: stats.awaiting.toLocaleString("pt-BR"),
      hint: "Sem resposta de órgão ou vereador",
    },
    {
      label: "Encaminhadas",
      value: stats.forwarded.toLocaleString("pt-BR"),
      hint: "Enviadas a um órgão ou representante",
    },
    {
      label: "Em andamento",
      value: stats.inProgress.toLocaleString("pt-BR"),
      hint: "Recebidas, em execução ou com solução informada",
    },
    {
      label: "Resolvidas",
      value: stats.resolved.toLocaleString("pt-BR"),
      hint: "Com solução confirmada",
    },
    {
      label: "Tempo médio de resposta",
      value: stats.avgResponseHours === null ? "—" : formatHours(stats.avgResponseHours),
      hint:
        stats.responded === 0
          ? "Ainda sem respostas registradas"
          : `Média de ${stats.responded} ${stats.responded === 1 ? "ocorrência respondida" : "ocorrências respondidas"}`,
    },
    {
      label: "Taxa de resolução",
      value: stats.resolutionRate === null ? "—" : formatPercent(stats.resolutionRate),
      hint: "Resolvidas ÷ registradas",
    },
  ];
  return (
    <dl
      data-stagger
      className="grid grid-cols-2 gap-3 rounded-[1.75rem] bg-muted p-3 sm:p-4 lg:grid-cols-4"
    >
      {items.map((it, i) => (
        <div
          key={it.label}
          className={`rounded-[1.25rem] bg-surface p-4 shadow-[var(--shadow-soft)] sm:p-5 ${i === 0 ? "col-span-2 lg:col-span-1" : ""}`}
        >
          <dt className="text-sm font-medium text-muted-foreground">{it.label}</dt>
          <dd className="stat-value">{it.value}</dd>
          <dd className="mt-1 text-xs text-muted-foreground">{it.hint}</dd>
        </div>
      ))}
    </dl>
  );
}

const select =
  "h-12 w-full min-w-0 rounded-full border border-border bg-surface px-4 text-base sm:text-sm";

/** Filtros do painel e da lista (formulário GET: funciona sem JavaScript). */
export function ReportFiltersForm({
  action,
  filters,
  categories,
  neighborhoods,
  order,
  hideNeighborhood,
}: {
  action: string;
  filters: ReportFilters;
  categories: ReportCategoryRow[];
  neighborhoods: { slug: string; name: string }[];
  order?: "recentes" | "apoios";
  hideNeighborhood?: boolean;
}) {
  return (
    <form
      method="get"
      action={action}
      className="panel grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
    >
      <div>
        <label htmlFor="f-periodo" className="sr-only">
          Período
        </label>
        <select
          id="f-periodo"
          name="periodo"
          defaultValue={filters.period ?? ""}
          className={select}
        >
          <option value="">Todo o período</option>
          {Object.entries(REPORT_PERIODS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      {!hideNeighborhood && neighborhoods.length > 0 && (
        <div>
          <label htmlFor="f-bairro" className="sr-only">
            Bairro
          </label>
          <select
            id="f-bairro"
            name="bairro"
            defaultValue={filters.neighborhoodSlug ?? ""}
            className={select}
          >
            <option value="">Todos os bairros</option>
            {neighborhoods.map((n) => (
              <option key={n.slug} value={n.slug}>
                {n.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="f-categoria" className="sr-only">
          Categoria
        </label>
        <select
          id="f-categoria"
          name="categoria"
          defaultValue={filters.categorySlug ?? ""}
          className={select}
        >
          <option value="">Todas as categorias</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="f-situacao" className="sr-only">
          Situação
        </label>
        <select
          id="f-situacao"
          name="situacao"
          defaultValue={filters.status ?? ""}
          className={select}
        >
          <option value="">Todas as situações</option>
          {Object.entries(REPORT_STATUS_FILTER).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      {order === "apoios" && <input type="hidden" name="ordem" value="apoios" />}
      <button
        type="submit"
        className="press h-12 rounded-full bg-foreground px-6 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
      >
        Filtrar
      </button>
    </form>
  );
}

/** Cartão de uma ocorrência na lista. */
export function ReportCard({ r }: { r: ReportListRow }) {
  const cover = r.media[0]?.key ?? r.photoKey;
  const title =
    r.title ?? `${REPORT_CATEGORY[r.category]}${r.locationHint ? `: ${r.locationHint}` : ""}`;
  return (
    <Link
      href={reportUrl(r)}
      className="group flex h-full gap-4 rounded-[1.375rem] border border-border bg-surface p-3 transition-[box-shadow,border-color] duration-200 hover:border-foreground/15 hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/fotos/${cover}`}
          alt=""
          loading="lazy"
          decoding="async"
          width={96}
          height={96}
          className="size-24 shrink-0 rounded-2xl bg-muted object-cover"
        />
      ) : (
        <span className="grid size-24 shrink-0 place-items-center rounded-2xl bg-muted">
          {r.categoryRef ? (
            <CategoryIcon icon={r.categoryRef.icon} color={r.categoryRef.color} size="lg" />
          ) : (
            <Camera className="size-6 text-muted-foreground" aria-hidden="true" />
          )}
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} />
          {r.categoryRef && (
            <span className="text-xs font-medium text-muted-foreground">{r.categoryRef.name}</span>
          )}
        </div>
        <p className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere] tracking-[-0.01em] group-hover:underline">
          {title}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {(r.neighborhood || r.locationHint) && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{r.neighborhood?.name ?? r.locationHint}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden="true" />
            {formatDate(r.createdAt)}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <HandHeart className="size-3.5" aria-hidden="true" />
            {r._count.supports} {r._count.supports === 1 ? "apoio" : "apoios"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {r.protocol} · por {reportAuthor(r)}
        </p>
      </div>
    </Link>
  );
}
