import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import { consultationState, formatDate } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { listConsultations } from "@/lib/participation";

export const metadata: Metadata = {
  title: "Consultas públicas",
  description: "Diga o que pensa sobre projetos e decisões em discussão em Gravataí.",
};
export const dynamic = "force-dynamic";

const STATE_LABEL = { SCHEDULED: "Agendada", OPEN: "Aberta", CLOSED: "Encerrada" } as const;
const TONE = { SCHEDULED: "info", OPEN: "success", CLOSED: "neutral" } as const;

export default async function ConsultationsPage() {
  const rows = await listConsultations().catch(() => []);
  const now = new Date();
  return (
    <>
      <PageHeader
        eyebrow="Participação"
        title="Consultas públicas"
        description="Consultas do Gravataí360 são consultivas: mostram a opinião de quem participou, não são pesquisa estatística nem substituem a votação dos representantes."
      />
      <div className="container-page space-y-4 py-8">
        {rows.length === 0 && (
          <p className="text-muted-foreground">Nenhuma consulta criada até agora.</p>
        )}
        <ul className="record-plain">
          {rows.map((c) => {
            const st = consultationState(c, now);
            return (
              <li key={c.id}>
                <Link href={`/consultas/${c.id}`} className="group block">
                  <Card className="space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{c.title}</span>
                      <Badge tone={TONE[st]}>{STATE_LABEL[st]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      De {formatDate(c.opensAt)} a {formatDate(c.closesAt)} · {c._count.votes}{" "}
                      {c._count.votes === 1 ? "participação" : "participações"}
                    </p>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
