import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { saveRescueIndicator } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, field } from "../ui";

export const metadata = { title: "Indicadores · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Indicators() {
  await requirePermission("content.edit", "/admin/resgate/indicadores");
  const rows = await prisma.rescueIndicator.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/indicadores"
        description="Impacto social. Sem valor conferido o site mostra 'Dados aguardando confirmação'. Para publicar: valor, fonte, período de referência e metodologia. Economia estimada só com metodologia técnica explicada."
      />
      <ul className="space-y-6">
        {rows.map((i) => (
          <li key={i.key} className="rounded-[1.5rem] bg-muted p-5">
            <p className="mb-3 font-semibold">
              {i.label}
              {i.unit && <span className="font-normal text-muted-foreground"> ({i.unit})</span>}
            </p>
            <form action={saveRescueIndicator} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input type="hidden" name="key" value={i.key} />
              <Field label="Valor" hint="Use vírgula para decimais">
                <input
                  name="value"
                  inputMode="decimal"
                  defaultValue={i.value?.toString().replace(".", ",") ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Período de referência" hint="Ex.: jan a out/2026">
                <input
                  name="period"
                  maxLength={80}
                  defaultValue={i.period ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Fonte">
                <input
                  name="source"
                  maxLength={160}
                  defaultValue={i.source ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Link da fonte">
                <input
                  name="sourceUrl"
                  type="url"
                  defaultValue={i.sourceUrl ?? ""}
                  className={field}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Metodologia">
                  <textarea
                    name="methodology"
                    rows={2}
                    maxLength={800}
                    defaultValue={i.methodology ?? ""}
                    className={area}
                  />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="published"
                  defaultChecked={i.published}
                  className="size-5"
                />
                Publicado
              </label>
              <div>
                <Button type="submit">Salvar {i.label}</Button>
              </div>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
