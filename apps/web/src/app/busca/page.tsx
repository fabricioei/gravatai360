import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { SmartSearch } from "@/components/smart-search";

export const metadata: Metadata = { title: "Busca" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().slice(0, 200);
  return (
    <>
      <PageHeader eyebrow="Busca" title="O que você quer saber sobre Gravataí?">
        <div className="mt-6 max-w-2xl">
          <SmartSearch defaultValue={query} autoFocus={!query} />
        </div>
      </PageHeader>
      <div className="container-page py-8">
        {query ? (
          <div className="rounded-2xl border border-border bg-surface p-6" role="status">
            <p className="font-medium">Ainda não há dados indexados para responder a “{query}”.</p>
            <p className="mt-2 text-sm text-muted-foreground">
              A busca textual e semântica sobre documentos oficiais (com citação das fontes) e a
              assistente Gravi serão ativadas após a importação das primeiras fontes validadas
              (Fases 3 e 6). Não respondemos sem dados verificáveis.
            </p>
          </div>
        ) : null}
      </div>
    </>
  );
}
