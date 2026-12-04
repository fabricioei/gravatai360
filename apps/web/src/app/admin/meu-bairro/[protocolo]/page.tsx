import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { prisma } from "@g360/database";
import { Badge, Button, Input, Label } from "@g360/ui";
import {
  PUBLIC_REPORT_STATUSES,
  REPORT_EVENT,
  REPORT_STATUS,
  REPORT_STATUS_TONE,
  formatDateTime,
  type ReportEventKey,
} from "@g360/shared";
import { ReportEditForm } from "@/components/admin-meu-bairro";
import { requirePermission } from "@/lib/authz";
import { listCategories, listNeighborhoods, reportUrl } from "@/lib/reports";
import { mergeReport, setMediaHidden } from "../../meu-bairro-actions";
import { setReportStatus } from "../../moderacao-actions";

export const metadata = { title: "Ocorrência" };
export const dynamic = "force-dynamic";

const area =
  "w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const select = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm";

const NEXT = [
  "FORWARDED",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "RESOLVED",
  "REOPENED",
  "DUPLICATE",
] as const;

export default async function AdminReport({ params }: { params: Promise<{ protocolo: string }> }) {
  const { protocolo } = await params;
  await requirePermission("moderation.review", `/admin/meu-bairro/${protocolo}`);
  const key = decodeURIComponent(protocolo).slice(0, 64);
  const r = await prisma.citizenReport.findFirst({
    where: { OR: [{ protocol: key.toUpperCase() }, { id: key }] },
    include: {
      user: { select: { name: true } },
      categoryRef: {
        select: { slug: true, name: true, agency: { select: { name: true, acronym: true } } },
      },
      neighborhood: { select: { id: true, name: true } },
      media: { orderBy: [{ phase: "asc" }, { sortOrder: "asc" }] },
      events: { orderBy: { createdAt: "asc" } },
      _count: { select: { supports: true } },
    },
  });
  if (!r) notFound();
  const [categories, neighborhoods, duplicateOf] = await Promise.all([
    listCategories(),
    listNeighborhoods(),
    r.duplicateOfId
      ? prisma.citizenReport.findUnique({
          where: { id: r.duplicateOfId },
          select: { id: true, protocol: true },
        })
      : null,
  ]);
  const isPublic = (PUBLIC_REPORT_STATUSES as readonly string[]).includes(r.status);
  const label = r.title ?? r.protocol ?? r.id;

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          href="/admin/meu-bairro"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Ocorrências
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge tone={REPORT_STATUS_TONE[r.status]}>{REPORT_STATUS[r.status]}</Badge>
          <code>{r.protocol ?? r.id}</code>
          <span>{r.categoryRef?.name}</span>
          {r.neighborhood && <span>{r.neighborhood.name}</span>}
          <span>{r._count.supports} apoios</span>
        </div>
        <h1 className="page-title [overflow-wrap:anywhere]">{label}</h1>
        <p className="text-sm text-muted-foreground">
          Enviada por {r.user.name}
          {r.anonymous ? " (aparece como “Morador anônimo” no site)" : ""} em{" "}
          {formatDateTime(r.createdAt)}.
          {duplicateOf && (
            <>
              {" "}
              Duplicada de{" "}
              <Link
                href={`/admin/meu-bairro/${duplicateOf.protocol ?? duplicateOf.id}`}
                className="underline underline-offset-2"
              >
                {duplicateOf.protocol ?? duplicateOf.id}
              </Link>
              .
            </>
          )}
        </p>
        {isPublic && (
          <a
            href={reportUrl(r)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-2"
          >
            Ver no site <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>

      <section aria-labelledby="fotos" className="space-y-3">
        <h2 id="fotos" className="section-title">
          Fotos
        </h2>
        <p className="text-sm text-muted-foreground">
          Oculte a foto que mostra rosto, placa, documento ou outro dado pessoal. Ela some do site e
          fica guardada para a equipe.
        </p>
        {r.media.length === 0 && <p className="text-muted-foreground">Sem fotos.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {r.media.map((m, i) => (
            <li key={m.id} className="space-y-2 rounded-3xl border border-border bg-surface p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/fotos/${m.key}`}
                alt={`Foto ${i + 1}${m.phase === "AFTER" ? " (depois)" : ""}`}
                loading="lazy"
                className={`aspect-[4/3] w-full rounded-2xl object-cover ${m.hidden ? "opacity-40" : ""}`}
              />
              <p className="text-xs text-muted-foreground">
                Foto {i + 1}
                {m.phase === "AFTER" ? " · depois" : ""}
                {m.hidden ? " · oculta no site" : " · visível no site"}
              </p>
              <form action={setMediaHidden} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="mediaId" value={m.id} />
                <input type="hidden" name="hidden" value={m.hidden ? "0" : "1"} />
                {!m.hidden && (
                  <div className="grid min-w-0 flex-1 gap-1">
                    <Label htmlFor={`mr-${m.id}`}>Motivo</Label>
                    <Input
                      id={`mr-${m.id}`}
                      name="reason"
                      maxLength={200}
                      placeholder="Rosto, placa, dado pessoal"
                      required
                    />
                  </div>
                )}
                <Button type="submit" size="sm" variant={m.hidden ? "outline" : "danger"}>
                  {m.hidden ? "Mostrar" : "Ocultar"}
                  <span className="sr-only"> foto {i + 1}</span>
                </Button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      {isPublic && (
        <section aria-labelledby="situacao" className="space-y-3">
          <h2 id="situacao" className="section-title">
            Situação
          </h2>
          <p className="text-sm text-muted-foreground">
            Cada mudança vira uma etapa da linha do tempo pública e avisa o autor e quem apoiou.
            Encaminhamento exige o canal; &quot;solução confirmada&quot; exige dizer como foi
            confirmada (foto, visita ou morador). Uma resposta, sozinha, nunca resolve a ocorrência.
          </p>
          <form
            action={setReportStatus}
            className="grid gap-3 rounded-3xl border border-border bg-surface p-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            <input type="hidden" name="reportId" value={r.id} />
            <div className="grid gap-1">
              <Label htmlFor="rs">Nova situação</Label>
              <select id="rs" name="status" className={select}>
                {NEXT.map((k) => (
                  <option key={k} value={k}>
                    {REPORT_STATUS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rf">Encaminhada para / canal</Label>
              <Input
                id="rf"
                name="forwardedTo"
                maxLength={200}
                placeholder="Ouvidoria, e-mail oficial"
                defaultValue={
                  r.categoryRef?.agency
                    ? `${r.categoryRef.agency.name}${r.categoryRef.agency.acronym ? ` (${r.categoryRef.agency.acronym})` : ""}`
                    : ""
                }
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rp">Protocolo oficial</Label>
              <Input id="rp" name="externalProtocol" maxLength={80} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="re">Previsão de resolução</Label>
              <Input id="re" name="expectedAt" type="date" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rd">Original (se duplicada)</Label>
              <Input id="rd" name="duplicateOfId" maxLength={64} placeholder="G360-2026-000001" />
            </div>
            <div className="grid gap-1 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="rn">
                Nota pública (obrigatória para confirmar solução ou reabrir)
              </Label>
              <textarea id="rn" name="note" rows={2} maxLength={1000} className={area} />
            </div>
            <div>
              <Button type="submit" size="sm">
                Salvar situação
              </Button>
            </div>
          </form>
        </section>
      )}

      {isPublic && (
        <section aria-labelledby="juntar" className="space-y-3">
          <h2 id="juntar" className="section-title">
            Juntar a outra ocorrência
          </h2>
          <p className="text-sm text-muted-foreground">
            Para o mesmo problema registrado duas vezes: esta vira &quot;Duplicada&quot;, com link
            para a original, e os apoios (e o autor) passam a contar na original.
          </p>
          <form action={mergeReport} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="reportId" value={r.id} />
            <div className="grid gap-1">
              <Label htmlFor="mg">Protocolo da original</Label>
              <Input id="mg" name="into" maxLength={64} placeholder="G360-2026-000001" required />
            </div>
            <Button type="submit" size="sm" variant="outline">
              Juntar
            </Button>
          </form>
        </section>
      )}

      <section aria-labelledby="corrigir" className="space-y-3">
        <h2 id="corrigir" className="section-title">
          Corrigir texto, categoria ou bairro
        </h2>
        <p className="text-sm text-muted-foreground">
          Use para tirar dado pessoal do texto ou acertar a categoria e o bairro. O texto anterior
          fica guardado só na auditoria.
        </p>
        <ReportEditForm
          report={{
            id: r.id,
            title: r.title ?? "",
            description: r.description,
            locationHint: r.locationHint ?? "",
            category: r.categoryRef?.slug ?? "",
            neighborhoodId: r.neighborhood?.id ?? "",
          }}
          categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
          neighborhoods={neighborhoods.map((n) => ({ id: n.id, name: n.name }))}
        />
      </section>

      <section aria-labelledby="historico" className="space-y-3">
        <h2 id="historico" className="section-title">
          Linha do tempo
        </h2>
        <ol className="space-y-2">
          {r.events.map((e) => (
            <li key={e.id} className="rounded-2xl border border-border bg-surface p-4 text-sm">
              <p className="font-medium">
                {REPORT_EVENT[e.type as ReportEventKey] ?? e.type}
                {!e.isPublic && <span className="text-muted-foreground"> · só equipe</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(e.createdAt)}
                {e.approximateDate ? " (data aproximada)" : ""}
                {e.target ? ` · ${e.target}` : ""}
                {e.externalProtocol ? ` · protocolo ${e.externalProtocol}` : ""}
              </p>
              {e.body && <p className="mt-1 whitespace-pre-wrap">{e.body}</p>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
