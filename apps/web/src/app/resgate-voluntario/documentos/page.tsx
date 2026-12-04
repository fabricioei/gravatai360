import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@g360/ui";
import { RESCUE_DOC_CATEGORY_LABEL } from "@g360/shared";
import { DocumentList } from "@/components/resgate/sections";
import { listDocuments, requireCampaignVisible } from "@/lib/resgate";

export const metadata: Metadata = {
  title: "Documentos do resgate voluntário",
  description:
    "Biblioteca pública da campanha Gravataí pela Vida: projetos de lei, atas, decisões, pareceres, notas oficiais e relatórios, com fonte.",
  alternates: { canonical: "/resgate-voluntario/documentos" },
};
export const dynamic = "force-dynamic";

const field =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default async function RescueDocuments({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string; de?: string; ate?: string }>;
}) {
  await requireCampaignVisible();
  const sp = await searchParams;
  const category = sp.categoria && sp.categoria in RESCUE_DOC_CATEGORY_LABEL ? sp.categoria : "";
  const docs = await listDocuments({ q: sp.q, category, from: sp.de, to: sp.ate });
  return (
    <div className="container-page py-12 sm:py-16">
      <Link
        href="/resgate-voluntario#documentos"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Gravataí pela Vida
      </Link>
      <h1 className="page-title mt-4">Documentos do resgate voluntário</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        Tudo com link para a fonte original. Use a busca e os filtros por categoria e data.
      </p>
      <form
        role="search"
        className="panel mt-8 grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1fr_1fr_auto] lg:items-end"
      >
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Buscar</span>
          <input name="q" defaultValue={sp.q ?? ""} maxLength={80} className={field} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Categoria</span>
          <select name="categoria" defaultValue={category} className={field}>
            <option value="">Todas</option>
            {Object.entries(RESCUE_DOC_CATEGORY_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">De</span>
          <input type="date" name="de" defaultValue={sp.de ?? ""} className={field} />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Até</span>
          <input type="date" name="ate" defaultValue={sp.ate ?? ""} className={field} />
        </label>
        <Button type="submit">Filtrar</Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground" role="status">
        {docs.length} documento(s)
      </p>
      <div className="mt-3">
        <DocumentList docs={docs} />
      </div>
    </div>
  );
}
