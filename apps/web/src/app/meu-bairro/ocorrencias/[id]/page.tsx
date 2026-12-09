import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  HandHeart,
  Map as MapIcon,
  MessageCircle,
  RotateCcw,
} from "lucide-react";
import { Button } from "@g360/ui";
import {
  REPORT_CATEGORY,
  REPORT_EVENT,
  REPORT_STATUS,
  REPORT_STATUS_HELP,
  REPORT_STATUS_TONE,
  REPORT_TRACK,
  SUPPORTABLE_REPORT_STATUSES,
  formatDate,
  formatDateTime,
  hasPermission,
  type ReportEventKey,
} from "@g360/shared";
import { CommentThread } from "@/components/comment-thread";
import { ShareButton } from "@/components/bill/share-button";
import { RegisterFab } from "@/components/meu-bairro";
import { CategoryIcon } from "@/components/report-icon";
import { ReportPointMap } from "@/components/report-point-map";
import { ReportAgency, toAgencyInfo } from "@/components/report-route";
import { authorSolutionDecision, toggleReportSupport } from "@/app/participacao/report-actions";
import { getViewer } from "@/lib/authz";
import { getReport, reportAuthor, reportUrl, type ReportDetail } from "@/lib/reports";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Cor do ponto ao lado da situação (mesmo tom do selo usado nas listas). */
const TONE_DOT = {
  neutral: "bg-muted-foreground",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-success",
  danger: "bg-danger",
} as const;

function titleOf(r: Pick<ReportDetail, "title" | "category" | "locationHint">) {
  return r.title ?? `${REPORT_CATEGORY[r.category]}${r.locationHint ? `: ${r.locationHint}` : ""}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const r = await getReport(id).catch(() => null);
  if (!r) return { title: "Ocorrência", robots: { index: false } };
  const title = titleOf(r);
  const where = r.neighborhood?.name ?? r.locationHint ?? "Gravataí";
  const description = `${REPORT_STATUS[r.status]} · ${where} · protocolo ${r.protocol}. ${r.description.slice(0, 140)}`;
  const cover = r.media.find((m) => m.phase === "REPORT" && m.kind === "PHOTO");
  return {
    title,
    description,
    alternates: { canonical: reportUrl(r) },
    openGraph: {
      title: `${title} · Meu Bairro, Minha Voz`,
      description,
      type: "article",
      url: `${SITE.url}${reportUrl(r)}`,
      ...(cover ? { images: [{ url: `${SITE.url}/api/fotos/${cover.key}` }] } : {}),
    },
    twitter: { card: cover ? "summary_large_image" : "summary" },
  };
}

/** Etapas da trilha concluídas, a partir dos eventos registrados. */
function doneSteps(
  events: ReportDetail["events"],
  status: ReportDetail["status"],
  isPublic: boolean,
) {
  const done = new Set<ReportEventKey>(events.map((e) => e.type as ReportEventKey));
  done.add("CREATED");
  // Publicada = validada (registros antigos não têm o evento com data).
  if (isPublic) done.add("VALIDATED");
  if (status === "REOPENED") {
    done.delete("SOLUTION_CONFIRMED");
    done.delete("SOLUTION_REPORTED");
  }
  return done;
}

/** Próxima etapa: a seguinte à última etapa concluída da trilha. */
function nextOf(done: Set<ReportEventKey>) {
  let last = -1;
  REPORT_TRACK.forEach((s, i) => {
    if (done.has(s)) last = i;
  });
  return REPORT_TRACK[last + 1];
}

export default async function OccurrencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviado?: string }>;
}) {
  const { id } = await params;
  const sent = (await searchParams).enviado === "1";
  const viewer = await getViewer();
  const r = await getReport(
    id,
    viewer
      ? { userId: viewer.user.id, canModerate: hasPermission(viewer.roles, "moderation.review") }
      : undefined,
  );
  if (!r) notFound();
  // Endereço canônico: sempre pelo protocolo.
  if (r.protocol && id !== r.protocol)
    permanentRedirect(`${reportUrl(r)}${sent ? "?enviado=1" : ""}`);

  const url = reportUrl(r);
  const title = titleOf(r);
  const open = (SUPPORTABLE_REPORT_STATUSES as readonly string[]).includes(r.status);
  const photos = r.media.filter((m) => m.kind === "PHOTO" && m.phase === "REPORT");
  const after = r.media.filter((m) => m.kind === "PHOTO" && m.phase === "AFTER");
  const done = doneSteps(r.events, r.status, r.isPublic);
  const nextStep = nextOf(done);
  const shareText = `${title} (${r.neighborhood?.name ?? "Gravataí"}). Esse problema também afeta você? Apoie no Gravataí360:`;
  const absolute = `${SITE.url}${url}`;

  const categoryName = r.categoryRef?.name ?? REPORT_CATEGORY[r.category];
  const osmUrl = r.coords
    ? `https://www.openstreetmap.org/?mlat=${r.coords.lat}&mlon=${r.coords.lng}#map=17/${r.coords.lat}/${r.coords.lng}`
    : null;
  const [cover, ...rest] = photos;
  const pointMap = r.coords ? (
    <ReportPointMap
      lat={r.coords.lat}
      lng={r.coords.lng}
      color={r.categoryRef?.color ?? undefined}
      label={`Mapa com o local aproximado: ${title}`}
    />
  ) : null;

  const total = REPORT_TRACK.length;
  const doneCount = REPORT_TRACK.filter((s) => done.has(s)).length;
  const showNext =
    Boolean(nextStep) && !["DUPLICATE", "REJECTED", "UNDER_MODERATION"].includes(r.status);
  const where = r.locationHint ?? null;

  return (
    <>
      <div className="container-page pb-28 pt-6 sm:pb-20 sm:pt-10">
        <Link
          href="/meu-bairro"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Meu Bairro, Minha Voz
        </Link>

        {sent && (
          <div role="status" className="mt-4 border-l-2 border-success py-1 pl-4 text-sm">
            <p className="font-semibold text-success">
              Ocorrência recebida. Protocolo {r.protocol}.
            </p>
            <p className="mt-1">
              Ela aparece no site depois da moderação, e você recebe um aviso a cada mudança.
            </p>
          </div>
        )}
        {r.status === "UNDER_MODERATION" && (
          <p role="status" className="mt-4 border-l-2 border-warning py-1 pl-4 text-sm">
            Em moderação: só você e a equipe veem esta ocorrência por enquanto.
          </p>
        )}

        {/* Cabeçalho: protocolo, título e uma frase com categoria, local, data e autor. */}
        <header className="mt-6 max-w-5xl sm:mt-8">
          <p className="text-sm text-muted-foreground tabular-nums">
            Protocolo <span className="font-medium text-foreground">{r.protocol}</span>
          </p>
          <h1 className="mt-3 max-w-[24ch] text-balance text-[2.125rem] font-semibold leading-[1.04] tracking-[-0.045em] [overflow-wrap:anywhere] sm:text-5xl lg:text-[3.75rem]">
            {title}
          </h1>
          <p className="mt-5 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {r.categoryRef && (
              <CategoryIcon
                icon={r.categoryRef.icon}
                color={r.categoryRef.color}
                size="sm"
                className="mr-2 align-[-0.3rem]"
              />
            )}
            <span className="font-medium text-foreground">{categoryName}</span>
            {where && <> em {where}</>}
            {r.neighborhood && (
              <>
                {where ? ", bairro " : " no bairro "}
                <Link
                  href={`/meu-bairro?bairro=${r.neighborhood.slug}`}
                  className="underline decoration-border underline-offset-4 hover:decoration-foreground"
                >
                  {r.neighborhood.name}
                </Link>
              </>
            )}
            . Registrada em {formatDate(r.createdAt)} por {reportAuthor(r)}.
          </p>
        </header>

        {r.status === "DUPLICATE" && r.duplicateOf && (
          <p className="mt-6 border-l-2 border-warning pl-4 text-sm">
            Este problema já tinha sido registrado.{" "}
            <Link href={reportUrl(r.duplicateOf)} className="font-medium underline">
              Veja e apoie a ocorrência original
            </Link>
            .
          </p>
        )}

        {/* Primeira dobra: a foto (ou o mapa, sem foto) ao lado da situação e do apoio. */}
        <div className="mt-8 grid grid-cols-1 gap-10 sm:mt-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0">
            {cover ? (
              <section aria-label="Fotos" className="space-y-3">
                <figure>
                  <a
                    href={`/api/fotos/${cover.key}`}
                    target="_blank"
                    rel="noopener"
                    className="block overflow-hidden rounded-2xl bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/fotos/${cover.key}`}
                      alt={`Foto 1 enviada pelo morador: ${categoryName}`}
                      loading="eager"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover lg:aspect-[3/2]"
                    />
                  </a>
                  {cover.hidden && (
                    <figcaption className="mt-1 text-xs text-warning">
                      Oculta ao público pela moderação
                    </figcaption>
                  )}
                </figure>
                {rest.length > 0 && (
                  <ul className="grid grid-cols-4 gap-2">
                    {rest.map((p, i) => (
                      <li key={p.key}>
                        <a
                          href={`/api/fotos/${p.key}`}
                          target="_blank"
                          rel="noopener"
                          className="block overflow-hidden rounded-lg bg-muted"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/fotos/${p.key}`}
                            alt={`Foto ${i + 2} enviada pelo morador: ${categoryName}`}
                            loading="lazy"
                            decoding="async"
                            className="aspect-square w-full object-cover"
                          />
                        </a>
                        {p.hidden && <p className="mt-1 text-xs text-warning">Oculta ao público</p>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  {photos.length === 1
                    ? "Foto enviada pelo morador e conferida pela equipe, sem rostos nem placas."
                    : `${photos.length} fotos enviadas pelo morador e conferidas pela equipe, sem rostos nem placas.`}{" "}
                  Toque para ampliar.
                </p>
              </section>
            ) : pointMap ? (
              <section aria-label="Local no mapa">
                <ReportPointMap
                  lat={r.coords!.lat}
                  lng={r.coords!.lng}
                  color={r.categoryRef?.color ?? undefined}
                  label={`Mapa com o local aproximado: ${title}`}
                  className="h-[18rem] sm:h-[24rem] lg:h-[32rem]"
                />
              </section>
            ) : (
              <div className="grid aspect-[4/3] place-items-center rounded-2xl border border-dashed border-border text-center text-sm text-muted-foreground">
                <p className="max-w-[28ch]">Esta ocorrência não tem foto nem ponto no mapa.</p>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-8">
            <section aria-labelledby="situacao" className="space-y-4">
              <h2 id="situacao" className="text-sm font-medium text-muted-foreground">
                Situação
              </h2>
              <p className="flex items-center gap-3 text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-[1.75rem]">
                <span
                  aria-hidden="true"
                  className={`size-2.5 shrink-0 rounded-full ${TONE_DOT[REPORT_STATUS_TONE[r.status]]}`}
                />
                {REPORT_STATUS[r.status]}
              </p>
              <p className="max-w-[46ch] text-muted-foreground">{REPORT_STATUS_HELP[r.status]}</p>
              <div className="space-y-2 pt-1">
                <div aria-hidden="true" className="grid grid-cols-8 gap-1">
                  {REPORT_TRACK.map((s) => (
                    <span
                      key={s}
                      className={`h-1.5 rounded-full ${done.has(s) ? "bg-accent-strong" : "bg-border"}`}
                    />
                  ))}
                </div>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {doneCount} de {total} etapas concluídas
                </p>
              </div>
              {showNext && nextStep && (
                <p className="border-t border-border pt-4 text-sm">
                  Próxima etapa esperada: <strong>{REPORT_EVENT[nextStep]}</strong>.
                </p>
              )}
              <details className="group border-t border-border">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  Ver todas as etapas
                  <ChevronDown
                    className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>
                <ol className="pb-1 text-sm" aria-label="Etapas">
                  {REPORT_TRACK.map((s, i) => {
                    const ok = done.has(s);
                    const isNext = s === nextStep;
                    return (
                      <li key={s} className="flex items-center gap-3 py-2">
                        <span
                          aria-hidden="true"
                          className={`grid size-6 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums ${ok ? "bg-accent-strong text-background" : isNext ? "border border-accent-strong text-accent-strong" : "border border-border text-muted-foreground"}`}
                        >
                          {ok ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                        </span>
                        <span className={ok || isNext ? "font-medium" : "text-muted-foreground"}>
                          {REPORT_EVENT[s]}
                          <span className="sr-only">{ok ? " (concluída)" : " (pendente)"}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </details>
            </section>

            <section
              aria-label="Apoio e compartilhamento"
              className="space-y-5 rounded-2xl bg-accent-soft p-5 sm:p-6"
            >
              <p className="flex items-baseline gap-3">
                <span className="text-5xl font-semibold tabular-nums tracking-[-0.05em]">
                  {r._count.supports}
                </span>
                <span className="text-base text-muted-foreground">
                  {r._count.supports === 1 ? "pessoa também afetada" : "pessoas também afetadas"}
                </span>
              </p>
              {r.isPublic && (
                <form action={toggleReportSupport}>
                  <input type="hidden" name="id" value={r.id} />
                  <Button
                    type="submit"
                    size="lg"
                    variant={r.supported ? "outline" : "primary"}
                    aria-pressed={r.supported}
                    disabled={r.isOwner || !open}
                    className="w-full"
                  >
                    {r.supported ? <Check aria-hidden="true" /> : <HandHeart aria-hidden="true" />}
                    {r.supported
                      ? "Você apoia (toque para retirar)"
                      : "Esse problema também me afeta"}
                  </Button>
                </form>
              )}
              {r.isPublic && (
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${absolute}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-medium hover:bg-muted"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    WhatsApp
                  </a>
                  <ShareButton url={absolute} title={title} text={shareText} fullWidth />
                </div>
              )}
              <p className="text-sm text-muted-foreground">
                {r.isOwner && open
                  ? "A ocorrência é sua. Os apoios mostram quantas outras pessoas também são afetadas."
                  : "Cada apoio mostra a quem resolve quantas pessoas sofrem com o mesmo problema."}
              </p>
            </section>
          </div>
        </div>

        {/* Corpo: relato, local e linha do tempo; ao lado, quem resolve. */}
        <div className="mt-16 grid grid-cols-1 gap-14 border-t border-foreground/80 pt-10 sm:mt-20 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0 space-y-14">
            <section aria-labelledby="descricao" className="space-y-4">
              <h2 id="descricao" className="text-2xl font-semibold tracking-[-0.03em]">
                O que está acontecendo
              </h2>
              <p className="max-w-[62ch] whitespace-pre-line text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
                {r.description}
              </p>
            </section>

            <section aria-labelledby="onde" className="space-y-5">
              <h2 id="onde" className="text-2xl font-semibold tracking-[-0.03em]">
                Onde fica
              </h2>
              {cover && pointMap}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  {r.locationHint && <p className="text-lg font-medium">{r.locationHint}</p>}
                  <p className="text-sm text-muted-foreground">
                    {r.neighborhood ? `Bairro ${r.neighborhood.name}. ` : ""}
                    {r.coords
                      ? "Ponto aproximado, cerca de 100 m, para proteger quem mora perto."
                      : "Sem localização no mapa."}
                  </p>
                </div>
                {osmUrl && (
                  <a
                    href={osmUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="press inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full border border-border px-4 text-sm font-medium hover:bg-muted"
                  >
                    <MapIcon className="size-4" aria-hidden="true" />
                    Abrir no OpenStreetMap
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </section>

            <section aria-labelledby="linha" className="space-y-6">
              <h2 id="linha" className="text-2xl font-semibold tracking-[-0.03em]">
                Linha do tempo
              </h2>
              <ol>
                {r.events.map((e) => {
                  const label = REPORT_EVENT[e.type as ReportEventKey] ?? e.type;
                  const dot =
                    e.type === "REOPENED"
                      ? "bg-danger"
                      : e.type === "SOLUTION_CONFIRMED"
                        ? "bg-success"
                        : "bg-accent-strong";
                  return (
                    <li
                      key={e.id}
                      className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-4 pb-7 before:absolute before:bottom-0 before:left-[0.5625rem] before:top-5 before:w-px before:bg-border last:pb-0 last:before:hidden"
                    >
                      <span aria-hidden="true" className="flex justify-center pt-1.5">
                        <span className={`size-2.5 rounded-full ring-4 ring-background ${dot}`} />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium">{label}</p>
                        <p className="text-sm text-muted-foreground tabular-nums">
                          <time dateTime={e.createdAt.toISOString()}>
                            {formatDateTime(e.createdAt)}
                          </time>
                          {e.approximateDate &&
                            " (data aproximada: registro anterior à linha do tempo)"}
                          {!e.isPublic && ", interno"}
                        </p>
                        {e.target && <p className="text-sm">Para: {e.target}</p>}
                        {e.externalProtocol && (
                          <p className="text-sm">
                            <FileText
                              className="mr-1 inline size-4 align-[-3px]"
                              aria-hidden="true"
                            />
                            Protocolo oficial: {e.externalProtocol}
                          </p>
                        )}
                        {e.expectedAt && (
                          <p className="text-sm">
                            <CalendarClock
                              className="mr-1 inline size-4 align-[-3px]"
                              aria-hidden="true"
                            />
                            Previsão informada: {formatDate(e.expectedAt)}
                          </p>
                        )}
                        {e.body && (
                          <p className="whitespace-pre-line text-sm text-muted-foreground">
                            {e.body}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {after.length > 0 && (
              <section aria-labelledby="depois" className="space-y-4">
                <h2 id="depois" className="text-xl font-semibold tracking-[-0.02em]">
                  Antes e depois
                </h2>
                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  {cover && (
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/fotos/${cover.key}`}
                        alt="Antes"
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-2xl object-cover"
                      />
                      <figcaption className="mt-2 text-sm text-muted-foreground">Antes</figcaption>
                    </figure>
                  )}
                  {after.map((p) => (
                    <figure key={p.key}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/fotos/${p.key}`}
                        alt="Depois da melhoria"
                        loading="lazy"
                        className="aspect-[4/3] w-full rounded-2xl object-cover"
                      />
                      <figcaption className="mt-2 text-sm text-muted-foreground">Depois</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="min-w-0 space-y-10 lg:border-l lg:border-border lg:pl-12">
            <ReportAgency agency={toAgencyInfo(r.categoryRef?.agency ?? null)} />
            {r.isOwner && r.status === "SOLUTION_REPORTED" && (
              <div className="space-y-3 border-t border-border pt-6">
                <h2 className="text-xl font-semibold tracking-[-0.02em]">Foi resolvido mesmo?</h2>
                <p className="text-sm text-muted-foreground">
                  Informaram uma solução. Só você ou a equipe, com foto ou visita, confirmam.
                </p>
                <form action={authorSolutionDecision}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="decision" value="confirm" />
                  <Button type="submit" className="w-full">
                    <Check aria-hidden="true" /> Sim, foi resolvido
                  </Button>
                </form>
              </div>
            )}
            {r.isOwner && ["SOLUTION_REPORTED", "RESOLVED"].includes(r.status) && (
              <form action={authorSolutionDecision} className="border-t border-border pt-6">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="decision" value="reopen" />
                <h2 className="text-xl font-semibold tracking-[-0.02em]">O problema continua?</h2>
                <fieldset className="mt-2 space-y-1 text-sm">
                  <legend className="sr-only">Motivo</legend>
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="radio" name="reason" value="voltou" required className="size-4" />{" "}
                    O problema voltou
                  </label>
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="radio" name="reason" value="nao_resolvido" className="size-4" />{" "}
                    Não foi resolvido de verdade
                  </label>
                </fieldset>
                <Button type="submit" variant="outline" className="mt-2 w-full">
                  <RotateCcw aria-hidden="true" /> Reabrir ocorrência
                </Button>
              </form>
            )}
            <p className="border-t border-border pt-6 text-sm text-muted-foreground">
              Registrar aqui não abre protocolo na Prefeitura.{" "}
              <Link href="/meu-bairro/metodologia" className="underline underline-offset-2">
                Como funciona
              </Link>
            </p>
          </aside>
        </div>

        <div className="mt-14 max-w-3xl border-t border-border pt-10 sm:mt-16">
          <CommentThread
            targetType="report"
            targetId={r.id}
            comments={r.comments}
            canComment={r.isPublic}
            signedIn={Boolean(viewer)}
            returnTo={url}
          />
        </div>
      </div>
      <RegisterFab />
    </>
  );
}
