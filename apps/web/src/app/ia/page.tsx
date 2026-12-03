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
      <div className="container-page grid gap-x-10 gap-y-12 py-8 sm:py-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {!enabled ? (
            <div role="status" className="max-w-2xl space-y-2 border-y border-foreground/15 py-8">
              <p className="section-title">O Gravi ainda está desligado.</p>
              <p className="text-muted-foreground">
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
        <aside aria-labelledby="regras" className="text-sm lg:col-span-4">
          <h2 id="regras" className="label-mono text-muted-foreground">
            Como o Gravi funciona
          </h2>
          <ul className="mt-4 divide-y divide-border border-y border-border text-muted-foreground [&>li]:py-2.5">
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
