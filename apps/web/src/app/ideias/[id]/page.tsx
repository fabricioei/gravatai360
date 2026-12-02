import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@g360/ui";
import { IDEA_STATUS, formatDate, hasPermission } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ModerationNotice, SupportButton } from "@/components/participation";
import { toggleIdeaSupport } from "@/app/participacao/actions";
import { getViewer } from "@/lib/authz";
import { getIdea, publicName } from "@/lib/participation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ideia" };

export default async function IdeaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviada?: string }>;
}) {
  const { id } = await params;
  const sent = (await searchParams).enviada === "1";
  const viewer = await getViewer();
  const idea = await getIdea(
    id,
    viewer
      ? { userId: viewer.user.id, canModerate: hasPermission(viewer.roles, "moderation.review") }
      : undefined,
  );
  if (!idea) notFound();
  const sections: [string, string | null][] = [
    ["O problema", idea.problem],
    ["A proposta", idea.proposal],
    ["Por que é importante", idea.justification],
    ["Quem se beneficia", idea.beneficiaries],
    ["Custos estimados", idea.estimatedCosts],
    ["Responsabilidade", idea.competence],
    ["Referências", idea.references],
  ];
  return (
    <>
      <PageHeader
        eyebrow={`Ideia · ${idea.category}`}
        title={idea.title}
        description={`Por ${publicName(idea.user.name)} em ${formatDate(idea.createdAt)}`}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Badge>{IDEA_STATUS[idea.status]}</Badge>
          {idea.moderation === "APPROVED" && (
            <SupportButton
              action={toggleIdeaSupport}
              id={idea.id}
              supported={idea.supported}
              count={idea._count.supports}
              returnTo={`/ideias/${idea.id}`}
              label={idea.title}
              disabled={idea.isOwner || idea.status === "ARCHIVED"}
            />
          )}
        </div>
      </PageHeader>
      <div className="container-page max-w-3xl space-y-6 py-8">
        {sent && (
          <p
            role="status"
            className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-success"
          >
            Ideia recebida. Você será avisado quando a moderação terminar.
          </p>
        )}
        <ModerationNotice status={idea.moderation} />
        {sections
          .filter(([, v]) => v)
          .map(([h, v]) => (
            <section key={h} className="space-y-1">
              <h2 className="text-lg font-semibold">{h}</h2>
              <p className="whitespace-pre-line">{v}</p>
            </section>
          ))}
      </div>
    </>
  );
}
