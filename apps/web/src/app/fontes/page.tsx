import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceHealthBadge } from "@/components/source-health";
import { getSourcesStatus } from "@/lib/data";

export const metadata: Metadata = { title: "Fontes de dados" };
export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const sources = await getSourcesStatus().catch(() => []);
  return (
    <>
      <PageHeader
        eyebrow="Transparência do projeto"
        title="Fontes de dados"
        description="Fontes oficiais registradas, com a situação de cada integração. Fontes ainda não validadas não alimentam nenhuma página."
      />
      <div className="container-page py-8">
        <ul className="record-list grid md:grid-cols-2 md:gap-x-10">
          {sources.map((s) => (
            <li key={s.id}>
              <Card className="h-full">
                <CardContent className="space-y-2 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="font-semibold">{s.name}</h2>
                    <SourceHealthBadge health={s.health} />
                  </div>
                  <p className="text-sm text-muted-foreground">{s.publisher}</p>
                  <a
                    href={s.baseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-accent-strong underline"
                  >
                    {s.baseUrl} <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                  {s.notes && <p className="text-sm text-muted-foreground">{s.notes}</p>}
                  <p className="text-xs text-muted-foreground">
                    Última verificação:{" "}
                    {s.lastCheckedAt ? formatDateTime(s.lastCheckedAt) : "ainda não verificada"}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        {sources.length === 0 && <p className="text-muted-foreground">Nenhuma fonte registrada.</p>}
      </div>
    </>
  );
}
