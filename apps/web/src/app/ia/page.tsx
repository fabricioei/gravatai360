import type { Metadata } from "next";
import Link from "next/link";
import { GRAVI_RULES } from "@g360/ai";
import { PageHeader } from "@/components/page-header";
import { GraviChat } from "@/components/gravi-chat";
import { getViewer } from "@/lib/authz";
import { GRAVI_LIMITS, graviEnabled } from "@/lib/gravi";

export const metadata: Metadata = {
  title: "Gravi",
  description: "Assistente que responde perguntas sobre Gravataí só com dados do site e fontes.",
};
export const dynamic = "force-dynamic";

export default async function GraviPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const q = ((await searchParams).q ?? "").slice(0, 500);
  const viewer = await getViewer();
  const enabled = graviEnabled();
  return (
    <>
      <PageHeader
        eyebrow="Inteligência artificial"
        title="Gravi"
        description="Pergunte sobre contratos, licitações, projetos de lei e representantes. O Gravi responde só com dados publicados aqui e mostra as fontes."
      />
      <div className="container-page grid gap-10 py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          {!enabled ? (
            <div
              role="status"
              className="space-y-2 rounded-2xl border border-border bg-surface p-5"
            >
              <p className="font-medium">O Gravi ainda está desligado.</p>
              <p className="text-sm text-muted-foreground">
                Ele será ligado quando a equipe configurar o serviço de IA. Enquanto isso, a{" "}
                <Link
                  href={q ? `/busca?q=${encodeURIComponent(q)}` : "/busca"}
                  className="underline"
                >
                  busca
                </Link>{" "}
                encontra os mesmos dados.
              </p>
            </div>
          ) : !viewer ? (
            <p>
              <Link href="/entrar?retorno=%2Fia" className="font-medium underline">
                Entre na sua conta
              </Link>{" "}
              para perguntar ao Gravi. Cada pessoa pode fazer até {GRAVI_LIMITS.perUserPerDay}{" "}
              perguntas por dia.
            </p>
          ) : (
            <GraviChat defaultQuestion={q} />
          )}
        </div>
        <aside aria-labelledby="regras" className="space-y-2 text-sm">
          <h2 id="regras" className="font-semibold">
            Como o Gravi funciona
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {GRAVI_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
            <li>
              Antes de aparecer, cada resposta passa por um verificador automático de fontes e
              valores.
            </li>
            <li>As perguntas ficam guardadas por 90 dias para controle de qualidade e de custo.</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
