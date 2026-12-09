import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { PageBody, PageSection } from "@/components/page-layout";
import { LiveDot } from "@/components/camara-live";
import { YoutubePlayer } from "@/components/youtube-player";
import { AutoRefresh } from "@/components/auto-refresh";
import { CAMARA_YOUTUBE_URL, getCamaraLive, liveSince } from "@/lib/camara-live";
import { withShare } from "@/lib/share-cards";
import { PageShare } from "@/components/page-share";

export const metadata: Metadata = withShare("ao-vivo", {
  title: "Câmara ao vivo",
  description:
    "Acompanhe as sessões da Câmara de Vereadores de Gravataí ao vivo, pela transmissão oficial no YouTube.",
});
export const dynamic = "force-dynamic";

const outLink =
  "inline-flex min-h-11 items-center gap-1.5 font-medium text-accent-strong underline-offset-4 hover:underline";

export default async function LivePage() {
  const status = await getCamaraLive();
  const live = status?.live ?? null;
  const recorded = status?.lastRecorded ?? null;
  const since = live ? liveSince(live.startedAt) : null;

  return (
    <>
      <PageHeader
        eyebrow="Política · Câmara"
        title={live ? "Sessão da Câmara" : "Câmara"}
        titleAccent={live ? "ao vivo agora" : "ao vivo"}
        description={
          live
            ? "Acompanhe a sessão dos vereadores de Gravataí pela transmissão oficial da Câmara."
            : "Quando a Câmara de Vereadores transmitir uma sessão, ela aparece aqui e num aviso no topo do site."
        }
      >
        <PageShare
          path="/ao-vivo"
          title="Câmara ao vivo"
          text="Sessão da Câmara de Gravataí pela transmissão oficial, com o que está sendo votado:"
          imageBase="/imagem/ao-vivo"
        />
      </PageHeader>
      <PageBody>
        {live ? (
          <PageSection
            id="transmissao"
            label="Transmissão oficial"
            title={live.title}
            description={
              <span className="inline-flex items-center gap-2">
                <LiveDot />
                Ao vivo{since ? ` · ${since}` : ""}
              </span>
            }
          >
            {live.embeddable ? (
              <YoutubePlayer videoId={live.videoId} title={live.title} live />
            ) : (
              <p className="text-muted-foreground">
                A Câmara não liberou esta transmissão para ser vista fora do YouTube.{" "}
                <a
                  href={`https://www.youtube.com/watch?v=${live.videoId}`}
                  className={outLink}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Assistir no YouTube
                </a>
              </p>
            )}
            <div className="flex flex-wrap gap-x-6 text-sm">
              <a
                href={`https://www.youtube.com/watch?v=${live.videoId}`}
                className={outLink}
                rel="noopener noreferrer"
                target="_blank"
              >
                Abrir no YouTube <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
              <Link href="/camara/sessoes" className={outLink}>
                O que a Câmara decidiu nas últimas sessões
              </Link>
              <Link href="/projetos-de-lei" className={outLink}>
                Ver os projetos em discussão
              </Link>
              <Link href="/vereadores" className={outLink}>
                Conhecer os vereadores
              </Link>
            </div>
          </PageSection>
        ) : (
          <>
            <AutoRefresh seconds={120} />
            <PageSection
              id="sem-sessao"
              label="Agora"
              title="Nenhuma sessão ao vivo neste momento"
              description="Esta página se atualiza sozinha a cada dois minutos. Quando a transmissão começar, o player aparece aqui."
              aside={
                <a
                  href={CAMARA_YOUTUBE_URL}
                  className={outLink}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Canal oficial da Câmara no YouTube{" "}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              }
            >
              {recorded ? (
                <div className="space-y-4">
                  <div>
                    <p className="label-mono text-muted-foreground">Última transmissão da Câmara</p>
                    <p className="mt-2 text-lg font-semibold leading-snug">{recorded.title}</p>
                    {recorded.startedAt && (
                      <p className="text-sm text-muted-foreground">
                        Transmitida em{" "}
                        {formatDate(recorded.startedAt, {
                          dateStyle: "long",
                          timeZone: "America/Sao_Paulo",
                        })}
                      </p>
                    )}
                  </div>
                  {recorded.embeddable ? (
                    <YoutubePlayer videoId={recorded.videoId} title={recorded.title} />
                  ) : (
                    <a
                      href={`https://www.youtube.com/watch?v=${recorded.videoId}`}
                      className={outLink}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Assistir no YouTube <ArrowUpRight className="size-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  As sessões gravadas ficam no canal oficial da Câmara no YouTube.
                </p>
              )}
            </PageSection>
          </>
        )}
        <PageSection
          id="sobre-transmissao"
          label="Fonte"
          title="De onde vem o vídeo"
          description="Transmissão pública e oficial da Câmara Municipal de Gravataí. O Gravataí360 não grava, corta nem edita as sessões."
        >
          <ul className="row-plain text-sm leading-relaxed text-muted-foreground">
            <li className="py-4">
              O vídeo só é carregado do YouTube quando você toca em “Assistir”. Antes disso, nenhum
              dado seu vai para o Google.
            </li>
            <li className="py-4">
              O aviso “Ao vivo” no topo do site é conferido pelo nosso servidor na API oficial do
              YouTube, a cada um ou dois minutos.
            </li>
          </ul>
        </PageSection>
      </PageBody>
    </>
  );
}
