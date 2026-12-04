import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { saveRescueFrame } from "../../resgate-actions";
import { Field, RescueAdminHeader, field } from "../ui";

export const metadata = { title: "Molduras · Resgate Voluntário" };
export const dynamic = "force-dynamic";

const THEMES = [
  ["red", "Vermelho resgate"],
  ["blue", "Azul institucional"],
  ["white", "Branco"],
] as const;

function FrameForm({
  f,
}: {
  f?: {
    id: string;
    phrase: string;
    tagline: string | null;
    theme: string;
    sortOrder: number;
    active: boolean;
  };
}) {
  return (
    <form
      action={saveRescueFrame}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1fr_6rem_auto_auto] lg:items-end"
    >
      {f && <input type="hidden" name="id" value={f.id} />}
      <Field label="Frase (maiúsculas no desenho)">
        <input
          name="phrase"
          required
          minLength={3}
          maxLength={60}
          defaultValue={f?.phrase}
          className={field}
        />
      </Field>
      <Field label="Linha de apoio">
        <input name="tagline" maxLength={60} defaultValue={f?.tagline ?? ""} className={field} />
      </Field>
      <Field label="Cor">
        <select name="theme" defaultValue={f?.theme ?? "red"} className={field}>
          {THEMES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ordem">
        <input
          name="sortOrder"
          type="number"
          min={0}
          max={999}
          defaultValue={f?.sortOrder ?? 10}
          className={field}
        />
      </Field>
      <label className="flex h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="active"
          defaultChecked={f?.active ?? true}
          className="size-5"
        />{" "}
        Ativa
      </label>
      <Button type="submit">{f ? "Salvar" : "Criar moldura"}</Button>
    </form>
  );
}

export default async function Frames() {
  await requirePermission("content.edit", "/admin/resgate/molduras");
  const [frames, usage] = await Promise.all([
    prisma.rescueFrame.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.rescueSupporterDevice.groupBy({ by: ["frameSlug"], _count: { _all: true } }),
  ]);
  const used = new Map(usage.map((u) => [u.frameSlug, u._count._all]));
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/molduras"
        description="Frases das molduras do 'Eu apoio'. A imagem é montada no aparelho de quem usa; mudar aqui muda para todos na hora. Moldura usada não é apagada: desative."
      />
      <section className="space-y-4">
        <h2 className="section-title">Molduras ({frames.length})</h2>
        <ul className="divide-y divide-border border-y border-border">
          {frames.map((f) => (
            <li key={f.id} className="space-y-2 py-5">
              <p className="text-xs text-muted-foreground">
                {used.get(f.slug) ?? 0} apoiador(es) baixaram ou compartilharam com esta moldura
              </p>
              <FrameForm f={f} />
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-4">
        <h2 className="section-title">Nova moldura</h2>
        <FrameForm />
      </section>
    </div>
  );
}
