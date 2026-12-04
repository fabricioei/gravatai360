import Link from "next/link";
import { ExternalLink, FileText } from "lucide-react";
import { cn } from "@g360/ui";
import {
  CONTACT_CHANNEL,
  RESCUE_COMMITMENT_STATUS_LABEL,
  RESCUE_DOC_CATEGORY_LABEL,
  RESCUE_PILLARS,
  RESCUE_STANCE_LABEL,
  VOTE_CHOICE,
  publicCount,
  formatDate,
  formatDay,
} from "@g360/shared";
import { RepresentativeAvatar } from "@/components/legislative";
import type { RescueCouncilor } from "@/lib/resgate";
import { ContactRepresentative } from "./contact";

const STANCE_STYLE = {
  SUPPORT: "bg-[#e7f5ee] text-[#0b6b45]",
  AGAINST: "bg-[#fdecee] text-[#8f0b21]",
  NONE_FOUND: "bg-muted text-muted-foreground",
  AWAITING_VOTE: "bg-[#eaf0fb] text-[#0a2a66]",
} as const;

const COMMITMENT_STYLE = {
  FULFILLED: "bg-[#e7f5ee] text-[#0b6b45]",
  IN_PROGRESS: "bg-[#eaf0fb] text-[#0a2a66]",
  AWAITING_RESPONSE: "bg-muted text-muted-foreground",
  DEADLINE_PASSED_UNPROVEN: "bg-[#fdecee] text-[#8f0b21]",
} as const;

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", className)}>
      {children}
    </span>
  );
}

function SourceLink({ url, label }: { url: string | null; label?: string | null }) {
  if (!url) return null;
  return (
    <a
      href={url}
      rel="noopener"
      className="inline-flex items-center gap-1 underline underline-offset-2"
    >
      {label || "Fonte"} <ExternalLink className="size-3" aria-hidden="true" />
    </a>
  );
}

/** Painel dos vereadores: posicionamento público documentado ≠ voto registrado na Câmara. */
export function CouncilorsPanel({
  councilors,
  hasProject,
}: {
  councilors: RescueCouncilor[];
  hasProject: boolean;
}) {
  if (councilors.length === 0)
    return (
      <p className="rounded-[1.5rem] bg-surface p-6 text-muted-foreground">
        Os perfis dos vereadores ainda não foram publicados no portal.
      </p>
    );
  const counts = Object.fromEntries(
    (Object.keys(RESCUE_STANCE_LABEL) as (keyof typeof RESCUE_STANCE_LABEL)[]).map((k) => [
      k,
      councilors.filter((c) => (c.position?.stance ?? "NONE_FOUND") === k).length,
    ]),
  ) as Record<keyof typeof RESCUE_STANCE_LABEL, number>;
  return (
    <div className="space-y-8">
      <dl className="fact-row">
        {(Object.keys(RESCUE_STANCE_LABEL) as (keyof typeof RESCUE_STANCE_LABEL)[]).map((k) => (
          <div key={k}>
            <dt className="text-sm text-muted-foreground">{RESCUE_STANCE_LABEL[k]}</dt>
            <dd className="figure mt-1 text-3xl">{counts[k]}</dd>
          </div>
        ))}
      </dl>
      <ul className="grid grid-cols-1 gap-x-10 md:grid-cols-2" data-stagger>
        {councilors.map((c) => {
          const stance = c.position?.stance ?? "NONE_FOUND";
          const vote = c.votes[0];
          return (
            <li key={c.id} className="flex gap-4 border-b border-border py-6">
              <RepresentativeAvatar name={c.name} photoUrl={c.photoUrl} />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-semibold">
                  <Link href={`/representantes/${c.slug}`} className="hover:underline">
                    {c.name}
                  </Link>
                  {c.party && (
                    <span className="font-normal text-muted-foreground"> · {c.party}</span>
                  )}
                </p>
                <dl className="grid gap-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <dt className="text-muted-foreground">Posicionamento público:</dt>
                    <dd>
                      <Tag className={STANCE_STYLE[stance]}>{RESCUE_STANCE_LABEL[stance]}</Tag>
                    </dd>
                  </div>
                  {c.position?.statement && (
                    <dd className="text-pretty text-muted-foreground">
                      “{c.position.statement}”
                      {c.position.statedAt &&
                        ` (${formatDay(c.position.statedAt, { dateStyle: "short" })})`}
                    </dd>
                  )}
                  {c.position?.sourceUrl && (
                    <dd className="text-xs text-muted-foreground">
                      <SourceLink url={c.position.sourceUrl} label={c.position.sourceLabel} />
                    </dd>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <dt className="text-muted-foreground">Voto oficial na Câmara:</dt>
                    <dd className="font-medium">
                      {vote ? (
                        <>
                          {VOTE_CHOICE[vote.choice]}
                          {vote.roundLabel && ` (${vote.roundLabel})`} ·{" "}
                          <span className="text-xs font-normal">
                            <SourceLink url={vote.sourceUrl} label="ata/registro" />
                          </span>
                        </>
                      ) : hasProject ? (
                        "Ainda não houve votação"
                      ) : (
                        "Projeto ainda não protocolado"
                      )}
                    </dd>
                  </div>
                  {c.contacts.length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <dt>Canais oficiais:</dt>
                      {c.contacts.map((ct) => (
                        <dd key={ct.id}>
                          {CONTACT_CHANNEL[ct.channel]}:{" "}
                          {ct.channel === "WEBSITE" ? (
                            <a href={ct.value} rel="noopener" className="underline">
                              site
                            </a>
                          ) : (
                            ct.value
                          )}{" "}
                          (<SourceLink url={ct.sourceUrl} label="fonte" />)
                        </dd>
                      ))}
                    </div>
                  )}
                </dl>
                <ContactRepresentative
                  name={c.name}
                  channels={c.contacts.map((ct) => ({
                    channel: ct.channel,
                    value: ct.value,
                    sourceUrl: ct.sourceUrl,
                  }))}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface CommitmentRow {
  id: string;
  title: string;
  authority: string;
  announcedAt: Date | null;
  deadline: Date | null;
  deadlineLabel: string | null;
  sourceUrl: string;
  sourceLabel: string | null;
  status: keyof typeof RESCUE_COMMITMENT_STATUS_LABEL;
  updates: unknown;
  updatedAt: Date;
}

/** Radar de compromissos: só fatos com fonte, sem adjetivos. */
export function CommitmentsRadar({ items }: { items: CommitmentRow[] }) {
  if (items.length === 0)
    return (
      <p className="rounded-[1.5rem] bg-surface p-6 text-muted-foreground">
        Nenhum compromisso público com fonte documental foi registrado até agora.
      </p>
    );
  return (
    <ul className="divide-y divide-border border-y border-border">
      {items.map((c) => {
        const updates = Array.isArray(c.updates)
          ? (c.updates as { date?: string; text?: string; sourceUrl?: string }[])
          : [];
        return (
          <li
            key={c.id}
            id={`compromisso-${c.id}`}
            className="grid gap-3 py-5 md:grid-cols-[minmax(0,1fr)_auto]"
          >
            <div className="space-y-1">
              <p className="font-semibold">{c.title}</p>
              <p className="text-sm text-muted-foreground">
                {c.authority}
                {c.announcedAt && ` · assumido em ${formatDay(c.announcedAt)}`}
                {(c.deadline || c.deadlineLabel) &&
                  ` · prazo anunciado: ${c.deadline ? formatDay(c.deadline) : c.deadlineLabel}`}
              </p>
              <p className="text-xs text-muted-foreground">
                <SourceLink url={c.sourceUrl} label={c.sourceLabel ?? "Fonte documental"} /> ·
                atualizado em {formatDate(c.updatedAt, { dateStyle: "short" })}
              </p>
              {updates.length > 0 && (
                <ul className="mt-2 space-y-1 border-l-2 border-border pl-3 text-sm">
                  {updates.map((u, i) => (
                    <li key={i}>
                      {u.date && <span className="text-muted-foreground">{u.date}: </span>}
                      {u.text}{" "}
                      {u.sourceUrl && (
                        <span className="text-xs">
                          <SourceLink url={u.sourceUrl} />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <Tag className={COMMITMENT_STYLE[c.status]}>
                {RESCUE_COMMITMENT_STATUS_LABEL[c.status]}
              </Tag>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export interface IndicatorRow {
  key: string;
  label: string;
  value: { toString(): string } | null;
  unit: string | null;
  source: string | null;
  sourceUrl: string | null;
  period: string | null;
  methodology: string | null;
  published: boolean;
  updatedAt: Date;
}

function formatIndicator(i: IndicatorRow) {
  const n = Number(i.value!.toString());
  if (i.unit === "R$")
    return n.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    });
  return `${nf.format(n)}${i.unit ? ` ${i.unit}` : ""}`;
}

/** Impacto social: cada número com fonte, período, data e metodologia; sem dado conferido, avisa. */
export function ImpactDashboard({ items }: { items: IndicatorRow[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => {
        const ok = i.published && i.value !== null && i.source;
        return (
          <div key={i.key} className="border-t border-border py-5">
            <dt className="text-sm text-muted-foreground">{i.label}</dt>
            <dd className={cn("mt-1", ok ? "figure text-3xl" : "text-base font-medium")}>
              {ok ? formatIndicator(i) : "Dados aguardando confirmação"}
            </dd>
            {ok && (
              <dd className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                <p>
                  Fonte: <SourceLink url={i.sourceUrl} label={i.source} />
                  {!i.sourceUrl && i.source}
                </p>
                {i.period && <p>Período: {i.period}</p>}
                <p>Atualizado em {formatDate(i.updatedAt, { dateStyle: "short" })}</p>
                {i.methodology && <p>Metodologia: {i.methodology}</p>}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}

export interface DocRow {
  id: string;
  slug: string;
  title: string;
  category: keyof typeof RESCUE_DOC_CATEGORY_LABEL;
  date: Date | null;
  url: string;
  sourceLabel: string;
  summary: string | null;
}

export function DocumentList({ docs }: { docs: DocRow[] }) {
  if (docs.length === 0)
    return <p className="text-muted-foreground">Nenhum documento publicado ainda.</p>;
  return (
    <ul className="divide-y divide-border border-y border-border">
      {docs.map((d) => (
        <li key={d.id} id={`doc-${d.slug}`} className="flex scroll-mt-24 gap-4 py-4">
          <FileText className="mt-1 size-5 shrink-0 text-[#0a2a66]" aria-hidden="true" />
          <div className="min-w-0">
            <a href={d.url} rel="noopener" className="font-medium hover:underline">
              {d.title}
            </a>
            <p className="text-xs text-muted-foreground">
              {RESCUE_DOC_CATEGORY_LABEL[d.category]}
              {d.date && ` · ${formatDay(d.date)}`} · {d.sourceLabel} ·{" "}
              <a href={`/resgate-voluntario/documentos#doc-${d.slug}`} className="underline">
                link para compartilhar
              </a>
            </p>
            {d.summary && <p className="mt-1 text-sm text-muted-foreground">{d.summary}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ApprovedSuggestions({
  items,
}: {
  items: {
    id: string;
    pillar: string;
    text: string;
    name: string | null;
    organization: string | null;
    publishName: boolean;
    authorKind: string;
  }[];
}) {
  if (items.length === 0) return null;
  const title = (slug: string) => RESCUE_PILLARS.find((p) => p.slug === slug)?.title ?? slug;
  return (
    <ul className="columns-1 gap-6 md:columns-2 [&>li]:mb-6">
      {items.map((s) => (
        <li key={s.id} className="break-inside-avoid border-l-2 border-[#0a2a66] pl-4">
          <p className="text-xs font-medium text-[#0a2a66]">{title(s.pillar)}</p>
          <p className="mt-1 whitespace-pre-line text-pretty">{s.text}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {s.publishName && s.name ? s.name : "Contribuição anônima"}
            {s.publishName && s.organization ? ` · ${s.organization}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Apoio por bairro em lista com barras (mesmos números do mapa). Bairros com menos de 3 assinaturas
 * aparecem juntos, sem número, para ninguém ser identificado.
 */
export function SupportByNeighborhood({
  rows,
}: {
  rows: { key: string; name: string; count: number }[];
}) {
  const shown = rows
    .map((r) => ({ ...r, value: publicCount(r.count) }))
    .filter((r): r is typeof r & { value: number } => r.value !== null);
  const few = rows.length - shown.length;
  if (rows.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Os bairros aparecem aqui conforme as assinaturas forem confirmadas.
      </p>
    );
  const max = Math.max(...shown.map((r) => r.value), 1);
  return (
    <div className="space-y-3">
      <ol className="space-y-2.5">
        {shown.slice(0, 15).map((r) => (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm"
          >
            <span className="truncate">{r.name}</span>
            <span aria-hidden="true" className="h-2.5 rounded-r bg-[#e8eef8]">
              <span
                className="block h-full rounded-r bg-[#0a2a66]"
                style={{ width: `${Math.max((r.value / max) * 100, 2)}%` }}
              />
            </span>
            <span className="text-right tabular-nums">
              {new Intl.NumberFormat("pt-BR").format(r.value)}
            </span>
          </li>
        ))}
      </ol>
      {shown.length > 15 && (
        <p className="text-xs text-muted-foreground">E mais {shown.length - 15} bairro(s).</p>
      )}
      {few > 0 && (
        <p className="text-xs text-muted-foreground">
          {few} bairro(s) com menos de 3 assinaturas, mostrados sem número para proteger quem
          assinou.
        </p>
      )}
    </div>
  );
}
