import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@g360/ui";
import { REPORT_CATEGORY, REPORT_STATUS, formatDate, hasPermission } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SupportButton } from "@/components/participation";
import { ReportCommentForm } from "@/components/comment-form";
import { toggleReportSupport } from "@/app/participacao/report-actions";
import { getViewer } from "@/lib/authz";
import { publicName } from "@/lib/participation";
import { getReport } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Problema registrado" };

export default async function ReportPage({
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
  const open = ["REGISTERED", "FORWARDED", "ACKNOWLEDGED"].includes(r.status);
  const back = `/meu-bairro/problemas/${r.id}`;
  return (
    <>
      <PageHeader
        eyebrow="Meu bairro"
        title={REPORT_CATEGORY[r.category]}
        description={`${r.locationHint ?? ""} · por ${publicName(r.user.name)} em ${formatDate(r.createdAt)}`}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Badge
            tone={
              r.status === "RESOLVED" ? "success" : r.status === "REJECTED" ? "danger" : "neutral"
            }
          >
            {REPORT_STATUS[r.status]}
          </Badge>
          {r.isPublic && (
            <SupportButton
              action={toggleReportSupport}
              id={r.id}
              supported={r.supported}
              count={r._count.supports}
              returnTo={back}
              label={`${REPORT_CATEGORY[r.category]}: ${r.locationHint ?? ""}`}
              disabled={r.isOwner || !open}
            />
          )}
        </div>
      </PageHeader>
      <div className="container-page max-w-3xl space-y-8 py-8">
        {sent && (
          <p
            role="status"
            className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-success"
          >
            Registro recebido. Ele aparece no site depois da moderação, e você recebe um aviso.
          </p>
        )}
        {r.status === "UNDER_MODERATION" && (
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm"
          >
            Em moderação: só você e a equipe veem este registro por enquanto.
          </p>
        )}
        {r.status === "DUPLICATE" && r.duplicateOf && (
          <p className="rounded-xl border border-border p-3 text-sm">
            Este problema já tinha sido registrado.{" "}
            <Link href={`/meu-bairro/problemas/${r.duplicateOf.id}`} className="underline">
              Veja e apoie o registro original
            </Link>
            .
          </p>
        )}
        {r.photoKey && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/fotos/${r.photoKey}`}
            alt={`Foto enviada pelo morador: ${REPORT_CATEGORY[r.category]}`}
            className="max-h-[480px] w-full rounded-2xl border border-border object-contain"
          />
        )}
        <section className="space-y-1">
          <h2 className="text-lg font-semibold">Descrição</h2>
          <p className="whitespace-pre-line">{r.description}</p>
        </section>
        <section className="space-y-1">
          <h2 className="text-lg font-semibold">Local</h2>
          <p>{r.locationHint}</p>
          {r.coords && (
            <p className="text-sm text-muted-foreground">
              Localização aproximada (cerca de 100 m):{" "}
              <a
                href={`https://www.openstreetmap.org/?mlat=${r.coords.lat}&mlon=${r.coords.lng}#map=17/${r.coords.lat}/${r.coords.lng}`}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="underline"
              >
                ver no mapa (OpenStreetMap)
              </a>
            </p>
          )}
        </section>
        {r.forwardedTo && (
          <section className="space-y-1">
            <h2 className="text-lg font-semibold">Encaminhamento</h2>
            <p>
              {r.forwardedTo}
              {r.forwardedAt ? `, em ${formatDate(r.forwardedAt)}` : ""}.
            </p>
          </section>
        )}
        <section aria-labelledby="comentarios" className="space-y-3">
          <h2 id="comentarios" className="text-lg font-semibold">
            Comentários
          </h2>
          {r.comments.length === 0 && (
            <p className="text-muted-foreground">Nenhum comentário publicado.</p>
          )}
          <ul className="space-y-3">
            {r.comments.map((c) => (
              <li key={c.id} className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">
                  {publicName(c.user.name)} · {formatDate(c.createdAt)}
                  {c.moderation === "PENDING" ? " · aguardando moderação (só você vê)" : ""}
                </p>
                <p className="mt-1 whitespace-pre-line">{c.body}</p>
              </li>
            ))}
          </ul>
          {r.isPublic &&
            (viewer ? (
              <ReportCommentForm reportId={r.id} />
            ) : (
              <p>
                <Link
                  href={`/entrar?retorno=${encodeURIComponent(back)}`}
                  className="font-medium underline"
                >
                  Entre na sua conta
                </Link>{" "}
                para apoiar ou comentar.
              </p>
            ))}
        </section>
        <p className="text-sm">
          <Link href="/meu-bairro" className="underline">
            Voltar para Meu bairro
          </Link>
        </p>
      </div>
    </>
  );
}
