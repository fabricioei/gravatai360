import { prisma } from "@g360/database";
import { Badge } from "@g360/ui";
import { AgencyForm } from "@/components/admin-meu-bairro";
import { requirePermission } from "@/lib/authz";
import { MeuBairroTabs } from "../tabs";

export const metadata = { title: "Quem resolve" };
export const dynamic = "force-dynamic";

export default async function Orgaos() {
  await requirePermission("content.edit", "/admin/meu-bairro/orgaos");
  const agencies = await prisma.publicAgency.findMany({
    orderBy: { name: "asc" },
    include: { categories: { select: { name: true }, orderBy: { sortOrder: "asc" } } },
  });

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="page-title">Meu Bairro</h1>
        <p className="text-muted-foreground">
          Órgãos que resolvem cada tipo de problema (secretaria, autarquia, concessionária). O
          morador vê o órgão, os canais oficiais e a fonte ao escolher a categoria e na página da
          ocorrência. Cadastre só com dados copiados de uma página oficial e informe quando
          conferiu. Depois, ligue cada categoria ao órgão na aba Categorias.
        </p>
      </div>
      <MeuBairroTabs current="/admin/meu-bairro/orgaos" />

      <section aria-labelledby="novo-orgao" className="space-y-3">
        <h2 id="novo-orgao" className="section-title">
          Novo órgão
        </h2>
        <div className="rounded-3xl border border-border bg-surface p-5">
          <AgencyForm />
        </div>
      </section>

      <section aria-labelledby="orgaos" className="space-y-3">
        <h2 id="orgaos" className="section-title">
          Órgãos ({agencies.length})
        </h2>
        {agencies.length === 0 && (
          <p className="text-muted-foreground">
            Nenhum órgão cadastrado. Até lá, o site diz ao morador que a equipe identifica o setor
            da Prefeitura e encaminha pelo canal oficial.
          </p>
        )}
        <ul className="space-y-3">
          {agencies.map((a) => (
            <li key={a.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {a.name}
                  {a.acronym ? ` (${a.acronym})` : ""}
                </span>
                {!a.active && <Badge tone="neutral">Desativado</Badge>}
                <span className="text-xs text-muted-foreground">
                  {a.categories.length
                    ? `Resolve: ${a.categories.map((c) => c.name).join(", ")}`
                    : "Nenhuma categoria ligada"}
                </span>
              </div>
              <AgencyForm
                agency={{
                  id: a.id,
                  name: a.name,
                  acronym: a.acronym,
                  channels: a.channels,
                  url: a.url,
                  sourceUrl: a.sourceUrl,
                  checkedAt: a.checkedAt.toISOString().slice(0, 10),
                  active: a.active,
                }}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
