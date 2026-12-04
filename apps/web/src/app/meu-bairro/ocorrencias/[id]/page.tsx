import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Clock,
  FileText,
  HandHeart,
  MapPin,
  MessageCircle,
  RotateCcw,
  User,
} from "lucide-react";
import { Button } from "@g360/ui";
import {
  REPORT_CATEGORY,
  REPORT_EVENT,
  REPORT_STATUS,
  REPORT_STATUS_HELP,
  REPORT_TRACK,
  SUPPORTABLE_REPORT_STATUSES,
  formatDate,
  formatDateTime,
  hasPermission,
  type ReportEventKey,
} from "@g360/shared";
import { CommentThread } from "@/components/comment-thread";
import { ShareButton } from "@/components/bill/share-button";
import { RegisterFab, StatusBadge } from "@/components/meu-bairro";
import { CategoryIcon } from "@/components/report-icon";
import { ReportRoute, toAgencyInfo } from "@/components/report-route";
import { authorSolutionDecision, toggleReportSupport } from "@/app/participacao/report-actions";
import { getViewer } from "@/lib/authz";
import { getReport, reportAuthor, reportUrl, type ReportDetail } from "@/lib/reports";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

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

  return (
    <>
      <div className="container-page max-w-4xl pb-28 pt-6 sm:pb-16 sm:pt-10">
        <Link
          href="/meu-bairro"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Meu Bairro, Minha Voz
        </Link>

        {sent && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm"
          >
            <p className="font-semibold text-success">
              Ocorrência recebida. Protocolo {r.protocol}.
            </p>
            <p className="mt-1">
              Ela aparece no site depois da moderação, e você recebe um aviso a cada mudança.
            </p>
          </div>
        )}
        {r.status === "UNDER_MODERATION" && (
          <p
            role="status"
            className="mt-4 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm"
          >
            Em moderação: só você e a equipe veem esta ocorrência por enquanto.
          </p>
        )}

        <header className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <span className="text-sm text-muted-foreground tabular-nums">
              Protocolo <strong className="font-semibold text-foreground">{r.protocol}</strong>
            </span>
          </div>
          <h1 className="text-balance text-[2rem] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">
            {title}
          </h1>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {r.categoryRef && (
              <li className="inline-flex items-center gap-2">
                <CategoryIcon icon={r.categoryRef.icon} color={r.categoryRef.color} size="sm" />
                {r.categoryRef.name}
              </li>
            )}
            {(r.neighborhood || r.locationHint) && (
              <li className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden="true" />
                {r.neighborhood ? (
                  <Link
                    href={`/meu-bairro?bairro=${r.neighborhood.slug}`}
                    className="underline-offset-2 hover:underline"
                  >
                    {r.neighborhood.name}
                  </Link>
                ) : (
                  r.locationHint
                )}
              </li>
            )}
            <li className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" />
              Registrada em {formatDate(r.createdAt)}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <User className="size-4" aria-hidden="true" />
              por {reportAuthor(r)}
            </li>
          </ul>
        </header>

        {r.status === "DUPLICATE" && r.duplicateOf && (
          <p className="panel mt-6 p-5 text-sm">
            Este problema já tinha sido registrado.{" "}
            <Link href={reportUrl(r.duplicateOf)} className="font-medium underline">
              Veja e apoie a ocorrência original
            </Link>
            .
          </p>
        )}

        {photos.length > 0 && (
          <section aria-label="Fotos" className="mt-8">
            <ul className={`grid gap-2 ${photos.length === 1 ? "" : "grid-cols-2 sm:grid-cols-3"}`}>
              {photos.map((p, i) => (
                <li
                  key={p.key}
                  className={i === 0 && photos.length > 1 ? "col-span-2 row-span-2" : ""}
                >
                  <a href={`/api/fotos/${p.key}`} target="_blank" rel="noopener" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/fotos/${p.key}`}
                      alt={`Foto ${i + 1} enviada pelo morador: ${r.categoryRef?.name ?? REPORT_CATEGORY[r.category]}`}
                      loading={i === 0 ? "eager" : "lazy"}
                      decoding="async"
                      className={`w-full rounded-2xl bg-muted object-cover ${photos.length === 1 ? "max-h-[520px] object-contain" : "aspect-square"}`}
                    />
                  </a>
                  {p.hidden && (
                    <p className="mt-1 text-xs text-warning">Oculta ao público pela moderação</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          aria-label="Apoio e compartilhamento"
          className="mt-6 flex flex-col gap-3 rounded-[1.75rem] bg-muted p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-full bg-surface text-accent-strong shadow-[var(--shadow-soft)]">
              <HandHeart className="size-6" aria-hidden="true" />
            </span>
            <p>
              <span className="block text-2xl font-semibold tabular-nums tracking-[-0.03em]">
                {r._count.supports}
              </span>
              <span className="text-sm text-muted-foreground">
                {r._count.supports === 1 ? "pessoa também afetada" : "pessoas também afetadas"}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {r.isPublic && (
              <form action={toggleReportSupport}>
                <input type="hidden" name="id" value={r.id} />
                <Button
                  type="submit"
                  size="lg"
                  variant={r.supported ? "outline" : "primary"}
                  aria-pressed={r.supported}
                  disabled={r.isOwner || !open}
                >
                  {r.supported ? <Check aria-hidden="true" /> : <HandHeart aria-hidden="true" />}
                  {r.supported ? "Você apoia · retirar" : "Esse problema também me afeta"}
                </Button>
              </form>
            )}
            {r.isPublic && (
              <>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${absolute}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="press inline-flex h-12 items-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-medium hover:bg-muted"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  WhatsApp
                </a>
                <ShareButton url={absolute} title={title} text={shareText} />
              </>
            )}
          </div>
          {r.isOwner && open && (
            <p className="text-xs text-muted-foreground sm:basis-full">
              A ocorrência é sua. Os apoios mostram quantas outras pessoas também são afetadas.
            </p>
          )}
        </section>

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-10">
            <section aria-labelledby="descricao" className="space-y-2">
              <h2 id="descricao" className="text-xl font-semibold tracking-[-0.02em]">
                O que está acontecendo
              </h2>
              <p className="whitespace-pre-line text-lg leading-relaxed">{r.description}</p>
            </section>

            <section aria-labelledby="linha" className="space-y-4">
              <h2 id="linha" className="text-xl font-semibold tracking-[-0.02em]">
                Linha do tempo
              </h2>
              <ol className="relative space-y-0">
                {r.events.map((e, i) => {
                  const label = REPORT_EVENT[e.type as ReportEventKey] ?? e.type;
                  const last = i === r.events.length - 1;
                  return (
                    <li key={e.id} className="relative flex gap-4 pb-6">
                      {!last && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[0.9375rem] top-8 h-[calc(100%-2rem)] w-px bg-border"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`grid size-8 shrink-0 place-items-center rounded-full ${e.type === "REOPENED" ? "bg-danger/10 text-danger" : e.type === "SOLUTION_CONFIRMED" ? "bg-success/15 text-success" : "bg-accent-soft text-accent-strong"}`}
                      >
                        {e.type === "REOPENED" ? (
                          <RotateCcw className="size-4" />
                        ) : (
                          <Check className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 space-y-1 pt-1">
                        <p className="font-medium">{label}</p>
                        <p className="text-sm text-muted-foreground">
                          <time dateTime={e.createdAt.toISOString()}>
                            {formatDateTime(e.createdAt)}
                          </time>
                          {e.approximateDate &&
                            " (data aproximada: registro anterior à linha do tempo)"}
                          {!e.isPublic && " · interno"}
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
                        {e.body && <p className="whitespace-pre-line text-sm">{e.body}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {nextStep && !["DUPLICATE", "REJECTED", "UNDER_MODERATION"].includes(r.status) && (
                <p className="text-sm text-muted-foreground">
                  Próxima etapa esperada: <strong>{REPORT_EVENT[nextStep]}</strong>.
                </p>
              )}
            </section>

            {after.length > 0 && (
              <section aria-labelledby="depois" className="space-y-3">
                <h2 id="depois" className="text-xl font-semibold tracking-[-0.02em]">
                  Antes e depois
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {photos[0] && (
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/fotos/${photos[0].key}`}
                        alt="Antes"
                        loading="lazy"
                        className="aspect-square w-full rounded-2xl object-cover"
                      />
                      <figcaption className="mt-1 text-sm text-muted-foreground">Antes</figcaption>
                    </figure>
                  )}
                  {after.map((p) => (
                    <figure key={p.key}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/fotos/${p.key}`}
                        alt="Depois da melhoria"
                        loading="lazy"
                        className="aspect-square w-full rounded-2xl object-cover"
                      />
                      <figcaption className="mt-1 text-sm text-muted-foreground">Depois</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )}

            <CommentThread
              targetType="report"
              targetId={r.id}
              comments={r.comments}
              canComment={r.isPublic}
              signedIn={Boolean(viewer)}
              returnTo={url}
            />
          </div>

          <aside className="space-y-4">
            <div className="rounded-[1.375rem] border border-border bg-surface p-5">
              <h2 className="text-sm font-medium text-muted-foreground">Situação atual</h2>
              <p className="mt-2 text-lg font-semibold tracking-[-0.02em]">
                {REPORT_STATUS[r.status]}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{REPORT_STATUS_HELP[r.status]}</p>
              <ol
                className="mt-4 space-y-2 border-t border-border pt-4 text-sm"
                aria-label="Etapas"
              >
                {REPORT_TRACK.map((s) => {
                  const ok = done.has(s);
                  return (
                    <li key={s} className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`grid size-5 shrink-0 place-items-center rounded-full ${ok ? "bg-accent-strong text-background" : "border border-border"}`}
                      >
                        {ok && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      <span className={ok ? "font-medium" : "text-muted-foreground"}>
                        {REPORT_EVENT[s]}
                        <span className="sr-only">{ok ? " (concluída)" : " (pendente)"}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="rounded-[1.375rem] border border-border bg-surface p-5">
              <h2 className="text-sm font-medium text-muted-foreground">Local</h2>
              {r.locationHint && <p className="mt-2">{r.locationHint}</p>}
              {r.neighborhood && (
                <p className="text-sm text-muted-foreground">Bairro {r.neighborhood.name}</p>
              )}
              {r.coords ? (
                <p className="mt-2 text-sm">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${r.coords.lat}&mlon=${r.coords.lng}#map=17/${r.coords.lat}/${r.coords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="underline"
                  >
                    Ver no mapa
                  </a>{" "}
                  <span className="text-muted-foreground">(ponto aproximado, cerca de 100 m)</span>
                </p>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Sem localização no mapa.</p>
              )}
            </div>
            <ReportRoute
              agency={toAgencyInfo(r.categoryRef?.agency ?? null)}
              heading="Quem resolve"
              headingLevel={2}
            />
            {r.isOwner && r.status === "SOLUTION_REPORTED" && (
              <div className="rounded-[1.375rem] border border-border bg-surface p-5">
                <h2 className="font-semibold">Foi resolvido mesmo?</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Informaram uma solução. Só você ou a equipe, com foto ou visita, confirmam.
                </p>
                <form action={authorSolutionDecision} className="mt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="decision" value="confirm" />
                  <Button type="submit" className="w-full">
                    <Check aria-hidden="true" /> Sim, foi resolvido
                  </Button>
                </form>
              </div>
            )}
            {r.isOwner && ["SOLUTION_REPORTED", "RESOLVED"].includes(r.status) && (
              <form
                action={authorSolutionDecision}
                className="rounded-[1.375rem] border border-border bg-surface p-5"
              >
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="decision" value="reopen" />
                <h2 className="font-semibold">O problema continua?</h2>
                <fieldset className="mt-2 space-y-2 text-sm">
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
            <p className="text-xs text-muted-foreground">
              Registrar aqui não abre protocolo na Prefeitura.{" "}
              <Link href="/meu-bairro/metodologia" className="underline">
                Como funciona
              </Link>
            </p>
          </aside>
        </div>
      </div>
      <RegisterFab />
    </>
  );
}
