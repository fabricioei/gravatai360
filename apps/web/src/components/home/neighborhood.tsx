import Link from "next/link";
import { MapPin } from "lucide-react";
import { REPORT_CATEGORY } from "@g360/shared";
import { SLOGAN } from "@/components/meu-bairro";
import type { ReportStats } from "@/lib/reports";
import { tidyPlace, type HeroReport } from "./hero";
import { HomeSection } from "./sections";

/**
 * O segundo pilar da inicial, ao lado das contas da Prefeitura: o que os moradores mostram nos bairros.
 * Números lidos do banco na visita (só ocorrências validadas e publicadas) e os problemas mais apoiados.
 * Sem nenhuma ocorrência, a seção explica como funciona e convida a registrar; nada é simulado.
 */
export function HomeNeighborhood({
  stats,
  reports,
}: {
  stats: ReportStats | null;
  reports: HeroReport[];
}) {
  const total = stats?.total ?? 0;
  const facts = stats
    ? [
        ["Problemas mostrados", stats.total],
        ["Em andamento", stats.inProgress],
        ["Resolvidos", stats.resolved],
      ]
    : [];
  return (
    <HomeSection
      id="meu-bairro"
      title="O que os moradores mostram nos bairros"
      description={
        <>
          {SLOGAN} Resposta não é solução: só marcamos resolvido quando a melhoria é confirmada no
          local.
        </>
      }
    >
      <div className="rounded-xl bg-accent-soft p-6 sm:p-8 lg:p-10">
        {total > 0 ? (
          // Três números curtos: lado a lado também no celular (a fact-row empilharia).
          <dl className="grid grid-cols-3 divide-x divide-foreground/10 border-y border-foreground/10">
            {facts.map(([label, n]) => (
              <div
                key={label}
                className="flex min-w-0 flex-col-reverse justify-end py-4 pl-3 first:pl-0 sm:py-5 sm:pl-6"
              >
                <dt className="text-pretty text-xs leading-snug text-muted-foreground sm:text-sm">
                  {label}
                </dt>
                <dd className="figure text-2xl font-semibold tracking-[-0.04em] sm:text-4xl">
                  {(n as number).toLocaleString("pt-BR")}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="max-w-xl text-pretty text-lg leading-relaxed">
            Buraco na rua, luz apagada, lixo acumulado: tire uma foto, marque o local e acompanhe
            cada passo até a solução. Leva menos de um minuto.
          </p>
        )}

        {reports.length > 0 && (
          <>
            <h3 className="mt-8 text-sm font-medium text-muted-foreground">
              Os mais apoiados pelos vizinhos
            </h3>
            <ul className="row-plain mt-2">
              {reports.map((r) => {
                const place = r.locationHint ? tidyPlace(r.locationHint) : "";
                return (
                  <li key={r.id}>
                    <Link
                      href={`/meu-bairro/ocorrencias/${r.id}`}
                      className="group flex min-h-14 items-start justify-between gap-4 py-4"
                    >
                      <span className="min-w-0">
                        <span className="block text-pretty font-medium leading-snug group-hover:underline group-hover:underline-offset-4">
                          {r.title ?? REPORT_CATEGORY[r.category]}
                        </span>
                        {place && (
                          <span className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{place}</span>
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                        {r.supports === 1 ? "1 apoio" : `${r.supports} apoios`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <Link
            href="/meu-bairro/novo"
            className="press inline-flex h-12 items-center justify-center rounded-full bg-foreground px-6 font-medium text-background"
          >
            Mostrar um problema
          </Link>
          <Link
            href="/meu-bairro?visao=mapa#ocorrencias"
            className="press inline-flex h-12 items-center justify-center rounded-full border border-foreground/20 px-6 font-medium"
          >
            Ver no mapa
          </Link>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          Fonte: registros dos moradores no Gravataí360, conferidos pela equipe antes de aparecer.{" "}
          <Link href="/meu-bairro/metodologia" className="underline underline-offset-2">
            Como contamos
          </Link>
        </p>
      </div>
    </HomeSection>
  );
}
