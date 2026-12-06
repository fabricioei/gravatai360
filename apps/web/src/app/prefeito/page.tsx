import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, Card, CardContent } from "@g360/ui";
import { OFFICE_LABEL } from "@g360/shared";
import { ElectionVotesLine } from "@/components/election";
import { PageHeader } from "@/components/page-header";
import { PageSection } from "@/components/page-layout";
import { AwaitingData, RepresentativeAvatar, TermLine } from "@/components/legislative";
import { MandateContracting } from "@/components/procurement";
import { listActiveByOffice } from "@/lib/legislative";
import { contractingSince } from "@/lib/procurement";

export const metadata: Metadata = {
  title: "Prefeito",
  description:
    "Prefeito(a) e vice em exercício em Gravataí, com mandato, partido e canais oficiais.",
};
export const dynamic = "force-dynamic";

export default async function MayorPage() {
  const reps = await listActiveByOffice(["MAYOR", "VICE_MAYOR"]).catch(() => []);
  const ordered = [...reps].sort((a, b) =>
    a.term.office === b.term.office ? 0 : a.term.office === "MAYOR" ? -1 : 1,
  );
  // Vínculo por órgão e período: contratações do Executivo desde o início do mandato do prefeito.
  const mayorTerm = ordered.find((r) => r.term.office === "MAYOR")?.term;
  const contracting = mayorTerm
    ? await contractingSince("prefeitura", mayorTerm.startDate.toISOString().slice(0, 10)).catch(
        () => null,
      )
    : null;
  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Prefeito"
        description="Quem governa a cidade agora, por qual partido e até quando. Compromissos, decretos e leis sancionadas serão ligados a este perfil, sempre com o documento oficial."
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        {ordered.length === 0 ? (
          <AwaitingData
            what="dados do Executivo"
            source="Prefeitura e Diário Oficial de Gravataí"
          />
        ) : (
          <PageSection id="governo" title="Quem governa agora">
            <ul className="grid grid-cols-1 border-t border-border md:grid-cols-2 md:gap-x-16">
              {ordered.map((r) => (
                <li key={r.id} className="border-b border-border">
                  <Card className="h-full rounded-none border-0 bg-transparent">
                    <CardContent className="flex h-full flex-col gap-4 px-0 py-8 sm:flex-row sm:items-center">
                      <RepresentativeAvatar name={r.ballotName} photoUrl={r.photoUrl} size="lg" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Badge tone="accent">{OFFICE_LABEL[r.term.office]}</Badge>
                        <h3 className="section-title">{r.ballotName}</h3>
                        <p className="text-sm text-muted-foreground">
                          <TermLine term={r.term} />
                        </p>
                        {r.election?.votes != null && (
                          <p className="text-sm text-muted-foreground">
                            <ElectionVotesLine election={r.election} />
                          </p>
                        )}
                        <Link
                          href={`/representantes/${r.slug}`}
                          className="inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline"
                        >
                          Ver perfil completo <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          </PageSection>
        )}
        <MandateContracting data={contracting} />
      </div>
    </>
  );
}
