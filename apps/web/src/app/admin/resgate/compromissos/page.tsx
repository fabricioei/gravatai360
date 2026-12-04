import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { RESCUE_COMMITMENT_STATUS_LABEL } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { saveCommitment } from "../../resgate-actions";
import { Field, RescueAdminHeader, area, dateInput, field } from "../ui";

export const metadata = { title: "Compromissos · Resgate Voluntário" };
export const dynamic = "force-dynamic";

type Row = Awaited<ReturnType<typeof prisma.rescueCommitment.findMany>>[number];

function updatesText(u: unknown) {
  if (!Array.isArray(u)) return "";
  return (u as { date?: string; text?: string; sourceUrl?: string }[])
    .map((x) => [x.date ?? "", x.text ?? "", x.sourceUrl ?? ""].join(" | "))
    .join("\n");
}

function CommitmentForm({ c }: { c?: Row }) {
  return (
    <form action={saveCommitment} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="sm:col-span-2">
        <Field label="Compromisso assumido (fato, sem adjetivos)">
          <input
            name="title"
            required
            minLength={5}
            maxLength={200}
            defaultValue={c?.title}
            className={field}
          />
        </Field>
      </div>
      <Field label="Autoridade responsável (cargo e órgão)">
        <input
          name="authority"
          required
          maxLength={160}
          defaultValue={c?.authority}
          className={field}
        />
      </Field>
      <Field label="Situação">
        <select name="status" defaultValue={c?.status ?? "AWAITING_RESPONSE"} className={field}>
          {Object.entries(RESCUE_COMMITMENT_STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Data do compromisso">
        <input
          type="date"
          name="announcedAt"
          defaultValue={dateInput(c?.announcedAt)}
          className={field}
        />
      </Field>
      <Field label="Prazo anunciado (data)">
        <input
          type="date"
          name="deadline"
          defaultValue={dateInput(c?.deadline)}
          className={field}
        />
      </Field>
      <Field label="Prazo como dito na fonte" hint="Ex.: 'em 30 dias', 'até o fim do ano'">
        <input
          name="deadlineLabel"
          maxLength={120}
          defaultValue={c?.deadlineLabel ?? ""}
          className={field}
        />
      </Field>
      <Field label="Fonte documental (link)">
        <input
          name="sourceUrl"
          type="url"
          required
          defaultValue={c?.sourceUrl ?? ""}
          className={field}
        />
      </Field>
      <Field label="Nome da fonte">
        <input
          name="sourceLabel"
          maxLength={120}
          defaultValue={c?.sourceLabel ?? ""}
          className={field}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Atualizações (uma por linha: AAAA-MM-DD | texto | https://fonte)">
          <textarea
            name="updates"
            rows={3}
            defaultValue={updatesText(c?.updates)}
            className={area}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="published"
          defaultChecked={c?.published ?? false}
          className="size-5"
        />
        Publicado no site
      </label>
      <div>
        <Button type="submit">{c ? "Salvar" : "Cadastrar compromisso"}</Button>
      </div>
    </form>
  );
}

export default async function Commitments() {
  await requirePermission("content.edit", "/admin/resgate/compromissos");
  const rows = await prisma.rescueCommitment.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/compromissos"
        description="Radar de compromissos: o que uma autoridade disse publicamente que faria, com fonte. 'Prazo encerrado sem comprovação' só depois do prazo e sem documento que comprove o cumprimento. Nada de acusação ou adjetivo."
      />
      <section className="space-y-4">
        <h2 className="section-title">Novo compromisso</h2>
        <div className="rounded-[1.5rem] bg-muted p-5">
          <CommitmentForm />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="section-title">Cadastrados ({rows.length})</h2>
        <ul className="space-y-4">
          {rows.map((c) => (
            <li key={c.id} className="rounded-[1.5rem] border border-border p-5">
              <CommitmentForm c={c} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
