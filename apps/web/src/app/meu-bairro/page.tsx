import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import {
  REPORT_CATEGORIES,
  REPORT_CATEGORY,
  REPORT_STATUS,
  formatDate,
  type ReportCategoryKey,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/procurement";
import { publicName } from "@/lib/participation";
import { listReports } from "@/lib/reports";

export const metadata: Metadata = {
  title: "Meu bairro",
  description: "Problemas da cidade registrados por moradores, com fotos, apoios e acompanhamento.",
};
export const dynamic = "force-dynamic";

export default async function NeighborhoodPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; ordem?: string; pagina?: string }>;
}) {
  const sp = await searchParams;
  const category = (REPORT_CATEGORIES as readonly string[]).includes(sp.tipo ?? "")
    ? (sp.tipo as ReportCategoryKey)
    : undefined;
  const order = sp.ordem === "apoios" ? "apoios" : "recentes";
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const data = await listReports({ category, order, page }).catch(() => ({
    rows: [],
    total: 0,
    pages: 1,
  }));
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (category) u.set("tipo", category);
    if (order === "apoios") u.set("ordem", "apoios");
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/meu-bairro?${s}` : "/meu-bairro";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";
  return (
    <>
      <PageHeader
        eyebrow="Cidade"
        title="Meu bairro"
        description="Buracos, falta de luz, alagamentos, lixo e outros problemas registrados por moradores. Apoie o que também afeta você: registros com mais apoios ganham prioridade no encaminhamento."
      >
        <Link
          href="/meu-bairro/novo"
          className="mt-4 inline-flex h-11 items-center rounded-xl bg-foreground px-5 text-sm font-medium text-background"
        >
          Registrar um problema
        </Link>
      </PageHeader>
      <div className="container-page space-y-10 py-8 sm:space-y-14 sm:py-12">
        <p className="text-sm text-muted-foreground">
          Registrar aqui não abre protocolo na Prefeitura. A equipe do Gravataí360 encaminha aos
          canais oficiais e mostra o andamento. Em emergência, ligue para a Defesa Civil (199) ou os
          Bombeiros (193).
        </p>
        <form method="get" className="panel flex flex-wrap gap-2 p-3">
          <label htmlFor="tipo" className="sr-only">
            Tipo de problema
          </label>
          <select id="tipo" name="tipo" defaultValue={category ?? ""} className={select}>
            <option value="">Todos os tipos</option>
            {REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {REPORT_CATEGORY[c]}
              </option>
            ))}
          </select>
          <label htmlFor="ordem" className="sr-only">
            Ordem
          </label>
          <select id="ordem" name="ordem" defaultValue={order} className={select}>
            <option value="recentes">Mais recentes</option>
            <option value="apoios">Mais apoiados</option>
          </select>
          <button
            type="submit"
            className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
          >
            Filtrar
          </button>
        </form>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {data.total} {data.total === 1 ? "registro publicado" : "registros publicados"}
        </p>
        {data.total === 0 && (
          <p className="text-muted-foreground">
            Nenhum problema publicado{category ? " deste tipo" : ""} até agora.
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.rows.map((r) => (
            <li key={r.id}>
              <Link href={`/meu-bairro/problemas/${r.id}`} className="group block h-full">
                <Card className="flex h-full gap-3 p-3 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  {r.photoKey && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/fotos/${r.photoKey}`}
                      alt=""
                      loading="lazy"
                      className="size-20 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{REPORT_CATEGORY[r.category]}</span>
                      <Badge tone={r.status === "RESOLVED" ? "success" : "neutral"}>
                        {REPORT_STATUS[r.status]}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-sm">{r.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.locationHint ? `${r.locationHint} · ` : ""}por {publicName(r.user.name)} em{" "}
                      {formatDate(r.createdAt)} · {r._count.supports}{" "}
                      {r._count.supports === 1 ? "apoio" : "apoios"}
                    </p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
        <Pager page={page} pages={data.pages} href={link} noun="registros" />
      </div>
    </>
  );
}
