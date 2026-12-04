import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@g360/database";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@g360/ui";
import {
  CONTACT_CHANNEL,
  OFFICE_LABEL,
  formatDate,
  formatDateTime,
  formatDay,
  hasPermission,
} from "@g360/shared";
import { StatusActions, StatusBadge } from "@/components/admin-status";
import { SourceLink, bioSourceLabel } from "@/components/legislative";
import { requirePermission } from "@/lib/authz";
import {
  removeContact,
  setRepresentativeBio,
  setRepresentativeStatus,
  setTermActive,
} from "../../legislativo-actions";

export const metadata = { title: "Revisar representante" };

/** Tela de revisão: mostra cada dado com a fonte para conferência antes de publicar. */
export default async function AdminRepresentativePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await requirePermission("content.edit", `/admin/representantes/${id}`);
  const rep = await prisma.representative.findUnique({
    where: { id },
    include: {
      terms: { include: { party: true }, orderBy: { startDate: "desc" } },
      contacts: true,
      _count: { select: { votes: true, authoredProjects: true } },
    },
  });
  if (!rep) notFound();
  const history = await prisma.auditLog.findMany({
    where: { entityType: "representative", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { actor: { select: { name: true } } },
  });
  const canManage = hasPermission(viewer.roles, "representatives.manage");
  const canPublish = canManage && hasPermission(viewer.roles, "content.publish");

  return (
    <div className="space-y-5">
      <Link href="/admin/representantes" className="text-sm text-accent-strong underline">
        ← Representantes
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="page-title">{rep.ballotName}</h1>
        <StatusBadge status={rep.status} />
      </div>
      <p className="text-sm text-muted-foreground">
        {rep.fullName} · slug <code>{rep.slug}</code> · origem {rep.origin} · {rep._count.votes}{" "}
        votos · {rep._count.authoredProjects} autorias
        {rep.verifiedAt ? ` · publicado pela última vez em ${formatDateTime(rep.verifiedAt)}` : ""}
      </p>
      {canPublish && (
        <StatusActions
          id={rep.id}
          status={rep.status}
          action={setRepresentativeStatus}
          label={rep.ballotName}
          blockPublish={
            rep.terms.length === 0 ? "Falta mandato com fonte para publicar." : undefined
          }
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mandatos</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {rep.terms.length === 0 && (
              <li className="text-muted-foreground">Sem mandato: não pode ser publicado.</li>
            )}
            {rep.terms.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{OFFICE_LABEL[t.office]}</span>
                  {t.party ? ` · ${t.party.acronym}` : ""} · {formatDay(t.startDate)} a{" "}
                  {t.endDate ? formatDay(t.endDate) : "atual"} ·{" "}
                  {t.isActive ? "em exercício" : "fora do exercício"}
                  {t.note ? ` · ${t.note}` : ""} <SourceLink href={t.sourceUrl} label="fonte" />
                </span>
                {canManage && (
                  <form action={setTermActive}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="isActive" value={t.isActive ? "false" : "true"} />
                    <Button type="submit" size="sm" variant="outline">
                      {t.isActive ? "Marcar fora do exercício" : "Marcar em exercício"}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Contatos</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {rep.contacts.length === 0 && (
              <li className="text-muted-foreground">Nenhum contato.</li>
            )}
            {rep.contacts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-all">
                  <span className="font-medium">{CONTACT_CHANNEL[c.channel]}:</span> {c.value} ·
                  verificado em {formatDate(c.verifiedAt)}{" "}
                  <SourceLink href={c.sourceUrl} label="fonte" />
                </span>
                {canManage && (
                  <form action={removeContact}>
                    <input type="hidden" name="id" value={c.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Remover
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {(rep.photoUrl || rep.bio) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Foto e apresentação</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {rep.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rep.photoUrl}
                alt={`Foto oficial de ${rep.ballotName}`}
                className="size-32 rounded-xl border border-border object-cover"
              />
            )}
            {rep.photoUrl && (
              <p className="break-all">
                Foto: {rep.photoUrl}{" "}
                {rep.photoSourceUrl && <SourceLink href={rep.photoSourceUrl} label="origem" />}
              </p>
            )}
            {rep.bio && <p className="whitespace-pre-line text-muted-foreground">{rep.bio}</p>}
            {rep.bioSourceUrl && (
              <SourceLink href={rep.bioSourceUrl} label={bioSourceLabel(rep.bioSourceUrl)} />
            )}
          </CardContent>
        </Card>
      )}

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Editar apresentação</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={setRepresentativeBio} className="space-y-3 text-sm">
              <input type="hidden" name="id" value={rep.id} />
              <div className="space-y-1">
                <label htmlFor="bio" className="font-medium">
                  Apresentação
                </label>
                <textarea
                  id="bio"
                  name="bio"
                  rows={6}
                  maxLength={1500}
                  defaultValue={rep.bio ?? ""}
                  className="w-full rounded-xl border border-border bg-surface p-3"
                />
                <p className="text-xs text-muted-foreground">
                  Só dados factuais que estão na fonte (nascimento, formação, cargos anteriores),
                  sem adjetivos nem avaliação. Deixe em branco para apagar.
                </p>
              </div>
              <div className="space-y-1">
                <label htmlFor="bioSourceUrl" className="font-medium">
                  Endereço da fonte
                </label>
                <input
                  id="bioSourceUrl"
                  name="bioSourceUrl"
                  type="url"
                  maxLength={500}
                  placeholder="https://"
                  defaultValue={rep.bioSourceUrl ?? ""}
                  className="h-11 w-full rounded-xl border border-border bg-surface px-3"
                />
                <p className="text-xs text-muted-foreground">
                  Obrigatório. Se for a Wikipédia, o perfil mostra “Fonte: Wikipédia (não oficial)”.
                  Perfil publicado volta para revisão ao salvar.
                </p>
              </div>
              <Button type="submit" size="sm">
                Salvar apresentação
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Histórico de alterações</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem alterações registradas no painel.</p>
        ) : (
          <ul className="row-list text-sm">
            {history.map((h) => (
              <li key={h.id} className="p-3">
                <code className="text-xs">{h.action}</code> · {h.actor?.name ?? "sistema"} ·{" "}
                {formatDateTime(h.createdAt)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
