import { prisma } from "@g360/database";
import { Badge } from "@g360/ui";
import { CategoryForm } from "@/components/admin-meu-bairro";
import { requirePermission } from "@/lib/authz";
import { listCategories } from "@/lib/reports";
import { MeuBairroTabs } from "../tabs";

export const metadata = { title: "Categorias do Meu Bairro" };
export const dynamic = "force-dynamic";

export default async function Categorias() {
  await requirePermission("content.edit", "/admin/meu-bairro/categorias");
  const [categories, counts, agencyRows] = await Promise.all([
    listCategories(),
    prisma.citizenReport.groupBy({ by: ["categoryId"], _count: { _all: true } }),
    prisma.publicAgency.findMany({ orderBy: { name: "asc" } }),
  ]);
  const agencies = agencyRows.map((a) => ({
    id: a.id,
    label: `${a.name}${a.acronym ? ` (${a.acronym})` : ""}${a.active ? "" : " · desativado"}`,
  }));
  const total = new Map(counts.map((c) => [c.categoryId, c._count._all]));

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="page-title">Meu Bairro</h1>
        <p className="text-muted-foreground">
          Categorias que o morador escolhe ao registrar. Categoria com ocorrências não é apagada:
          desative para tirar do formulário (as ocorrências antigas continuam com ela).
        </p>
      </div>
      <MeuBairroTabs current="/admin/meu-bairro/categorias" />

      <section aria-labelledby="nova" className="space-y-3">
        <h2 id="nova" className="section-title">
          Nova categoria
        </h2>
        <div className="rounded-3xl border border-border bg-surface p-5">
          <CategoryForm agencies={agencies} />
        </div>
      </section>

      <section aria-labelledby="existentes" className="space-y-3">
        <h2 id="existentes" className="section-title">
          Categorias ({categories.length})
        </h2>
        <ul className="space-y-3">
          {categories.map((c) => (
            <li key={c.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{ backgroundColor: c.color }}
                />
                <span className="font-medium">{c.name}</span>
                {!c.active && <Badge tone="neutral">Desativada</Badge>}
                {!c.agency && <Badge tone="warning">Sem órgão responsável</Badge>}
                <span className="text-xs text-muted-foreground">
                  {total.get(c.id) ?? 0} ocorrências
                </span>
              </div>
              <CategoryForm
                agencies={agencies}
                category={{
                  id: c.id,
                  name: c.name,
                  slug: c.slug,
                  icon: c.icon,
                  color: c.color,
                  sector: c.sector,
                  agencyId: c.agencyId,
                  active: c.active,
                  sortOrder: c.sortOrder,
                }}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
