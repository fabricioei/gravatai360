import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_DOC_CATEGORY_LABEL } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { saveRescueDocument } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, dateInput, field } from "../ui";

export const metadata = { title: "Documentos · Resgate Voluntário" };
export const dynamic = "force-dynamic";

type Row = Awaited<ReturnType<typeof prisma.rescueDocument.findMany>>[number];

function DocForm({ d }: { d?: Row }) {
  return (
    <form action={saveRescueDocument} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="sm:col-span-2">
        <Field label="Título">
          <input
            name="title"
            required
            minLength={5}
            maxLength={200}
            defaultValue={d?.title}
            className={field}
          />
        </Field>
      </div>
      <Field label="Categoria">
        <select name="category" defaultValue={d?.category ?? "OTHER"} className={field}>
          {Object.entries(RESCUE_DOC_CATEGORY_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Data do documento">
        <input type="date" name="date" defaultValue={dateInput(d?.date)} className={field} />
      </Field>
      <Field label="Link do documento original (https)">
        <input name="url" type="url" required defaultValue={d?.url ?? ""} className={field} />
      </Field>
      <Field label="Fonte (órgão, veículo)">
        <input
          name="sourceLabel"
          required
          maxLength={120}
          defaultValue={d?.sourceLabel ?? ""}
          className={field}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Resumo em linguagem simples (opcional)">
          <textarea
            name="summary"
            rows={2}
            maxLength={800}
            defaultValue={d?.summary ?? ""}
            className={area}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="published"
          defaultChecked={d?.published ?? false}
          className="size-5"
        />
        Publicado no site
      </label>
      <div>
        <Button type="submit">{d ? "Salvar" : "Cadastrar documento"}</Button>
      </div>
    </form>
  );
}

export default async function Documents() {
  await requirePermission("content.edit", "/admin/resgate/documentos");
  const rows = await prisma.rescueDocument.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/documentos"
        description="Biblioteca pública. Sempre o link do documento original (Câmara, Prefeitura, Justiça, veículo de imprensa). Decisões judiciais: só as públicas, sem dados de pessoas."
      />
      <section className="space-y-4">
        <h2 className="section-title">Novo documento</h2>
        <div className="rounded-[1.5rem] bg-muted p-5">
          <DocForm />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="section-title">Cadastrados ({rows.length})</h2>
        <ul className="space-y-4">
          {rows.map((d) => (
            <li key={d.id} className="rounded-[1.5rem] border border-border p-5">
              <DocForm d={d} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
