import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_STEP_STATUS_LABEL, formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { saveTimelineStep } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, dateInput, field } from "../ui";

export const metadata = { title: "Linha do tempo · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Timeline() {
  await requirePermission("content.edit", "/admin/resgate/linha-do-tempo");
  const steps = await prisma.rescueTimelineStep.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/linha-do-tempo"
        description="Só marque uma etapa como concluída ou em andamento com fonte pública (link https). Sem data conferida, deixe a data vazia e explique na observação. Cada alteração fica na auditoria."
      />
      <ol className="space-y-6">
        {steps.map((s) => (
          <li key={s.id} id={s.slug} className="rounded-[1.5rem] bg-muted p-5">
            <p className="mb-3 text-xs text-muted-foreground">
              Etapa {s.sortOrder} · atualizada {formatDateTime(s.updatedAt)}
            </p>
            <form action={saveTimelineStep} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={s.id} />
              <Field label="Título">
                <input
                  name="title"
                  required
                  defaultValue={s.title}
                  maxLength={120}
                  className={field}
                />
              </Field>
              <Field label="Situação">
                <select name="status" defaultValue={s.status} className={field}>
                  {Object.entries(RESCUE_STEP_STATUS_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Descrição (linguagem simples)">
                  <textarea
                    name="description"
                    rows={2}
                    maxLength={1000}
                    defaultValue={s.description ?? ""}
                    className={area}
                  />
                </Field>
              </div>
              <Field label="Data">
                <input type="date" name="date" defaultValue={dateInput(s.date)} className={field} />
              </Field>
              <Field
                label="Observação sobre a data"
                hint="Ex.: prevista para março, sem data oficial"
              >
                <input
                  name="dateNote"
                  maxLength={120}
                  defaultValue={s.dateNote ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Fonte (link)">
                <input
                  name="sourceUrl"
                  type="url"
                  defaultValue={s.sourceUrl ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Nome da fonte">
                <input
                  name="sourceLabel"
                  maxLength={120}
                  defaultValue={s.sourceLabel ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Documento (link)">
                <input
                  name="documentUrl"
                  type="url"
                  defaultValue={s.documentUrl ?? ""}
                  className={field}
                />
              </Field>
              <Field label="Nome do documento">
                <input
                  name="documentLabel"
                  maxLength={120}
                  defaultValue={s.documentLabel ?? ""}
                  className={field}
                />
              </Field>
              <div className="sm:col-span-2">
                <Button type="submit">Salvar etapa</Button>
              </div>
            </form>
          </li>
        ))}
      </ol>
    </div>
  );
}
