"use client";
import { useActionState } from "react";
import { Button, Input, Label } from "@g360/ui";
import { REPORT_ICONS } from "@g360/shared";
import { editReport, saveCategory, type AdminFormState } from "@/app/admin/meu-bairro-actions";

const area =
  "w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const select = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm";

function Feedback({ state }: { state: AdminFormState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}
    >
      {state.message}
    </p>
  );
}

/** Correção da ocorrência pela equipe (texto, categoria, bairro), sempre com motivo. */
export function ReportEditForm({
  report,
  categories,
  neighborhoods,
}: {
  report: {
    id: string;
    title: string;
    description: string;
    locationHint: string;
    category: string;
    neighborhoodId: string;
  };
  categories: { slug: string; name: string }[];
  neighborhoods: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(editReport, { ok: false });
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="reportId" value={report.id} />
      <div className="grid gap-1 sm:col-span-2">
        <Label htmlFor="ed-title">Título</Label>
        <Input id="ed-title" name="title" defaultValue={report.title} maxLength={90} required />
      </div>
      <div className="grid gap-1 sm:col-span-2">
        <Label htmlFor="ed-desc">Descrição</Label>
        <textarea
          id="ed-desc"
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={report.description}
          className={area}
        />
      </div>
      <div className="grid gap-1 sm:col-span-2">
        <Label htmlFor="ed-hint">Rua e ponto de referência</Label>
        <Input
          id="ed-hint"
          name="locationHint"
          defaultValue={report.locationHint}
          maxLength={200}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="ed-cat">Categoria</Label>
        <select id="ed-cat" name="category" defaultValue={report.category} className={select}>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="ed-nb">Bairro</Label>
        <select
          id="ed-nb"
          name="neighborhoodId"
          defaultValue={report.neighborhoodId}
          className={select}
        >
          <option value="">Sem bairro</option>
          {neighborhoods.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1 sm:col-span-2">
        <Label htmlFor="ed-reason">Motivo da correção (fica só na auditoria)</Label>
        <Input id="ed-reason" name="reason" maxLength={300} required />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pending}>
          Salvar correção
        </Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Formulário de categoria (nova ou existente). */
export function CategoryForm({
  category,
}: {
  category?: {
    id: string;
    name: string;
    slug: string;
    icon: string;
    color: string;
    sector: string | null;
    active: boolean;
    sortOrder: number;
  };
}) {
  const [state, action, pending] = useActionState(saveCategory, { ok: false });
  const p = category?.id ?? "nova";
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="grid gap-1">
        <Label htmlFor={`${p}-name`}>Nome</Label>
        <Input id={`${p}-name`} name="name" defaultValue={category?.name} maxLength={60} required />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${p}-slug`}>Endereço (slug)</Label>
        <Input
          id={`${p}-slug`}
          name="slug"
          defaultValue={category?.slug}
          maxLength={60}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          required
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${p}-icon`}>Ícone</Label>
        <select
          id={`${p}-icon`}
          name="icon"
          defaultValue={category?.icon ?? "CircleHelp"}
          className={select}
        >
          {REPORT_ICONS.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${p}-color`}>Cor</Label>
        <Input
          id={`${p}-color`}
          name="color"
          type="color"
          defaultValue={category?.color ?? "#475569"}
          className="h-10 p-1"
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${p}-sector`}>Setor responsável sugerido</Label>
        <Input
          id={`${p}-sector`}
          name="sector"
          defaultValue={category?.sector ?? ""}
          maxLength={160}
          placeholder="Ex.: Secretaria de Obras"
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${p}-order`}>Ordem</Label>
        <Input
          id={`${p}-order`}
          name="sortOrder"
          type="number"
          min={0}
          max={10000}
          defaultValue={category?.sortOrder ?? 100}
        />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="active"
          value="1"
          defaultChecked={category?.active ?? true}
          className="size-4"
        />
        Ativa no formulário
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <Button
          type="submit"
          size="sm"
          variant={category ? "outline" : "primary"}
          disabled={pending}
        >
          {category ? (
            <>
              Salvar<span className="sr-only"> categoria {category.name}</span>
            </>
          ) : (
            "Criar categoria"
          )}
        </Button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
