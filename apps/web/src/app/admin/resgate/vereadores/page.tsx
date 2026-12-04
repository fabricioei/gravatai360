import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_STANCE_LABEL } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { listActiveByOffice } from "@/lib/legislative";
import { saveRepPosition } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, dateInput, field } from "../ui";

export const metadata = { title: "Vereadores · Resgate Voluntário" };
export const dynamic = "force-dynamic";

export default async function Councilors() {
  await requirePermission("content.edit", "/admin/resgate/vereadores");
  const reps = await listActiveByOffice(["COUNCILOR"]).catch(() => []);
  const positions = await prisma.rescueRepPosition.findMany({
    where: { representativeId: { in: reps.map((r) => r.id) } },
  });
  const pos = new Map(positions.map((p) => [p.representativeId, p]));
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/vereadores"
        description="Registre só manifestações públicas documentadas (discurso em sessão, nota, entrevista, publicação oficial). Apoio ou contrário exige link e data. Sem fonte, deixe 'Sem manifestação pública localizada': isso nunca é tratado como oposição. O voto oficial vem sozinho do módulo legislativo quando o projeto estiver vinculado."
      />
      {reps.length === 0 && (
        <p className="text-muted-foreground">Nenhum vereador em exercício publicado no portal.</p>
      )}
      <ul className="space-y-6">
        {reps.map((r) => {
          const p = pos.get(r.id);
          return (
            <li key={r.id} id={r.slug} className="rounded-[1.5rem] bg-muted p-5">
              <p className="mb-3 font-semibold">
                {r.ballotName}
                {r.term.party && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    · {r.term.party.acronym}
                  </span>
                )}
              </p>
              <form action={saveRepPosition} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input type="hidden" name="representativeId" value={r.id} />
                <Field label="Classificação">
                  <select name="stance" defaultValue={p?.stance ?? "NONE_FOUND"} className={field}>
                    {Object.entries(RESCUE_STANCE_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Data da manifestação">
                  <input
                    type="date"
                    name="statedAt"
                    defaultValue={dateInput(p?.statedAt)}
                    className={field}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Trecho ou resumo fiel da manifestação">
                    <textarea
                      name="statement"
                      rows={2}
                      maxLength={600}
                      defaultValue={p?.statement ?? ""}
                      className={area}
                    />
                  </Field>
                </div>
                <Field label="Fonte (link)">
                  <input
                    name="sourceUrl"
                    type="url"
                    defaultValue={p?.sourceUrl ?? ""}
                    className={field}
                  />
                </Field>
                <Field label="Nome da fonte">
                  <input
                    name="sourceLabel"
                    maxLength={120}
                    defaultValue={p?.sourceLabel ?? ""}
                    className={field}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Button type="submit">Salvar {r.ballotName}</Button>
                </div>
              </form>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
