import { prisma } from "@g360/database";
import { Badge } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { MeuBairroTabs } from "../tabs";

export const metadata = { title: "Bairros do Meu Bairro" };
export const dynamic = "force-dynamic";

interface Row {
  id: string;
  name: string;
  slug: string;
  source_url: string | null;
  has_boundary: boolean;
  reports: number;
}

function source(url: string | null, hasBoundary: boolean) {
  if (!hasBoundary) return "Sem contorno";
  if (url?.includes("openstreetmap")) return "OpenStreetMap (não oficial)";
  return "Fonte oficial";
}

export default async function Bairros() {
  await requirePermission("moderation.review", "/admin/meu-bairro/bairros");
  const m = await getMunicipality();
  const rows = m
    ? await prisma.$queryRaw<Row[]>`
        SELECT n.id, n.name, n.slug, n."sourceUrl" AS source_url,
               n.boundary IS NOT NULL AS has_boundary,
               (SELECT COUNT(*)::int FROM citizen_reports r WHERE r."neighborhoodId" = n.id) AS reports
        FROM neighborhoods n
        WHERE n."municipalityId" = ${m.id}
        ORDER BY n.name`
    : [];
  const withBoundary = rows.filter((r) => r.has_boundary).length;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="page-title">Meu Bairro</h1>
        <p className="text-muted-foreground">
          {rows.length} bairros cadastrados, {withBoundary} com contorno no mapa. Os bairros vêm do
          arquivo oficial carregado pelo comando <code>bairros:importar</code> (veja
          docs/MEU-BAIRRO.md); por isso não são editados aqui.
        </p>
      </div>
      <MeuBairroTabs current="/admin/meu-bairro/bairros" />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum bairro cadastrado ainda. As ocorrências ficam sem bairro até o arquivo oficial ser
          carregado.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-3xl border border-border bg-surface">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm"
            >
              <a
                href={`/meu-bairro/${r.slug}`}
                className="font-medium underline-offset-2 hover:underline"
              >
                {r.name}
              </a>
              <Badge tone={r.has_boundary ? "success" : "neutral"}>
                {source(r.source_url, r.has_boundary)}
              </Badge>
              <span className="text-muted-foreground">{r.reports} ocorrências</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
