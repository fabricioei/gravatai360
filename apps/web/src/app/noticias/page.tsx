import type { Metadata } from "next";
import Link from "next/link";
import { formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { UPDATE_CATEGORY, listUpdates, type UpdateCategory } from "@/lib/updates";
import { PageRow, PageSection } from "@/components/page-layout";

export const metadata: Metadata = {
  title: "Central de atualizações",
  description:
    "O que mudou em Gravataí: leis, decretos, projetos, votações, licitações, contratos, relatórios fiscais e notas do Acontece em Gravataí, sempre com a fonte.",
};
export const dynamic = "force-dynamic";

export default async function UpdatesPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const sp = await searchParams;
  const category = sp.tipo && sp.tipo in UPDATE_CATEGORY ? (sp.tipo as UpdateCategory) : undefined;
  const items = await listUpdates(category).catch(() => []);
  const tabs: [UpdateCategory | "", string][] = [
    ["", "Tudo"],
    ...(Object.entries(UPDATE_CATEGORY) as [UpdateCategory, string][]),
  ];

  // Agrupa por mês para facilitar a leitura no celular.
  const groups = new Map<string, typeof items>();
  for (const it of items) {
    const k = formatDay(it.date, { month: "long", year: "numeric" });
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }

  return (
    <>
      <PageHeader
        eyebrow="Notícias"
        title="Central de atualizações"
        description="O que mudou recentemente na Prefeitura, na Câmara e na cidade, a partir de registros oficiais e de notas revisadas pela equipe. Cada item leva à fonte."
      />
      <div className="container-page space-y-10 py-10 sm:py-14">
        <PageRow label="Filtrar por assunto">
          <nav aria-label="Filtrar atualizações" className="flex flex-wrap gap-2 text-sm">
            {tabs.map(([value, label]) => (
              <Link
                key={value || "tudo"}
                href={value ? `/noticias?tipo=${value}` : "/noticias"}
                aria-current={(category ?? "") === value ? "page" : undefined}
                className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
              >
                {label}
              </Link>
            ))}
          </nav>
        </PageRow>

        {items.length === 0 ? (
          <div className="space-y-2 rounded-[1.75rem] bg-muted p-6 sm:p-8">
            <h2 className="text-lg font-semibold">Nenhuma atualização publicada ainda</h2>
            <p className="text-muted-foreground">
              Esta central mostra apenas atos oficiais já coletados e conferidos (leis, decretos,
              projetos, votações, licitações, contratos e relatórios fiscais). Assim que houver
              registros publicados, eles aparecem aqui em ordem de data.
            </p>
            <p className="text-sm">
              <Link href="/fontes" className="text-accent-strong underline">
                Ver a situação das fontes
              </Link>
            </p>
          </div>
        ) : (
          [...groups.entries()].map(([month, list], gi) => (
            <PageSection
              key={month}
              id={`mes-${gi}`}
              title={<span className="block first-letter:uppercase">{month}</span>}
            >
              <ol className="divide-y divide-border border-y border-foreground/15">
                {list.map((it) => (
                  <li key={it.key} id={it.anchor} className="scroll-mt-24 space-y-1 py-5">
                    <p className="text-xs text-muted-foreground">
                      <time dateTime={it.date.toISOString()}>
                        {it.dateMeaning === "coleta"
                          ? `Disponível desde ${formatDay(it.date)}`
                          : formatDay(it.date)}
                      </time>{" "}
                      · {it.kind}
                    </p>
                    <h3 className="text-lg font-medium leading-snug tracking-[-0.015em]">
                      <Link href={it.href} className="hover:underline">
                        {it.title}
                      </Link>
                    </h3>
                    {it.summary && it.category !== "cidade" && (
                      <p className="line-clamp-3 text-sm text-muted-foreground">{it.summary}</p>
                    )}
                    {it.category === "cidade" && it.summary && (
                      <p className="text-sm text-muted-foreground">{it.summary}</p>
                    )}
                    {it.aiAssisted && (
                      <p className="text-xs text-muted-foreground">
                        Resumo do portal, escrito com apoio de IA e revisado pela equipe.
                      </p>
                    )}
                    <SourceLink href={it.sourceUrl} label={it.sourceLabel} />
                  </li>
                ))}
              </ol>
            </PageSection>
          ))
        )}

        <PageSection id="sobre" title="Sobre esta central">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Leis, projetos, licitações, contratos e relatórios vêm diretamente dos registros
              oficiais exibidos no portal.
            </li>
            <li>
              As notas do “Acontece em Gravataí” são resumos escritos pelo portal, com apoio de
              inteligência artificial, e só aparecem depois de revisadas por uma pessoa da equipe.
              Cada nota leva à matéria ou ao documento original; não reproduzimos o texto de
              terceiros.
            </li>
            <li>
              A data é a do próprio ato (publicação, assinatura, votação). Para relatórios fiscais,
              mostramos quando o relatório ficou disponível no portal.
            </li>
            <li>Mostramos as 50 atualizações mais recentes de cada filtro.</li>
          </ul>
        </PageSection>
      </div>
    </>
  );
}
