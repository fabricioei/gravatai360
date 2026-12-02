import { prisma } from "@g360/database";
import { formatDay, hasPermission, type IptuRule } from "@g360/shared";
import { StatusActions, StatusBadge } from "@/components/admin-status";
import { SourceLink } from "@/components/legislative";
import { TaxRuleForm } from "@/components/tax-rule-form";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { importTaxRule, setTaxRuleStatus } from "../impostos-actions";

export const metadata = { title: "Regras de impostos" };

export default async function AdminTaxPage() {
  const viewer = await requirePermission("content.edit", "/admin/impostos");
  const m = await getMunicipality();
  const rules = m
    ? await prisma.taxRule.findMany({
        where: { municipalityId: m.id },
        orderBy: [{ fiscalYear: "desc" }, { version: "desc" }],
        take: 50,
      })
    : [];
  const canPublish = hasPermission(viewer.roles, "content.publish");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Regras de impostos (IPTU)</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          O simulador só usa uma regra publicada. Cada regra traz a planta de valores, as alíquotas
          e a base legal com link. Confira cada número na lei antes de publicar. Publicar uma versão
          arquiva a anterior do mesmo exercício. O formato está em docs/IMPOSTOS.md.
        </p>
      </div>
      <section className="rounded-2xl border border-border bg-surface p-4">
        <TaxRuleForm action={importTaxRule} />
      </section>
      {rules.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma regra cadastrada.</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {rules.map((r) => {
            const p = r.parameters as unknown as IptuRule;
            const label = `${r.fiscalYear} v${r.version}`;
            return (
              <li key={r.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    IPTU {r.fiscalYear} · versão {r.version}
                  </span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm">{r.name}</p>
                <p className="text-xs text-muted-foreground">
                  {r.legalBasis} · vigente desde {formatDay(r.effectiveFrom)} ·{" "}
                  {p.zones?.length ?? 0} zonas · {p.buildingStandards?.length ?? 0} padrões ·{" "}
                  {p.rateMode === "marginal" ? "alíquota progressiva" : "alíquota por faixa"} ·{" "}
                  <SourceLink href={r.legalBasisUrl} label="base legal" />
                </p>
                {canPublish && (
                  <StatusActions
                    id={r.id}
                    status={r.status}
                    action={setTaxRuleStatus}
                    label={`IPTU ${label}`}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
