import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { PageBody } from "@/components/page-layout";
import { listSessionDays } from "@/lib/legislative";
import { sessionDayLabel, sessionKindsLabel } from "@/lib/session-labels";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("sessoes", {
  title: "Sessões da Câmara",
  description:
    "O que a Câmara de Vereadores de Gravataí decidiu em cada sessão: votações, votos contrários e presença, com o registro oficial.",
});
export const dynamic = "force-dynamic";

export default async function SessionsPage() {
  const days = await listSessionDays().catch(() => []);
  return (
    <>
      <PageHeader
        eyebrow="Política · Câmara"
        title="O que a Câmara decidiu, sessão a sessão"
        description="Cada sessão em uma página: o que foi votado, quem votou contra e quem estava presente."
      />
      <PageBody>
        {days.length === 0 ? (
          <p className="text-muted-foreground">Nenhuma sessão importada ainda.</p>
        ) : (
          <ul className="row-plain">
            {days.map((d) => (
              <li key={d.day}>
                <Link
                  href={`/camara/sessoes/${d.day}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-5"
                >
                  <span className="text-lg font-semibold tracking-[-0.02em]">
                    {sessionDayLabel(d.day)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {sessionKindsLabel(d.kinds)} ·{" "}
                    {d.votes ? `${d.votes} votos registrados` : "sem votação nominal publicada"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PageBody>
    </>
  );
}
