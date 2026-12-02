import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Sobre", description: SITE.description };

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="Sobre"
        title="O que é o Gravataí360"
        description={`${SITE.slogan} ${SITE.concept}`}
      />
      <Prose>
        <p>
          O Gravataí360 é uma plataforma <strong>independente, apartidária e gratuita</strong> que
          transforma dados públicos de Gravataí/RS em informações simples, com fonte e data, e abre
          canais organizados de participação.
        </p>
        <h2>O que o projeto não é</h2>
        <ul>
          <li>Não é um canal oficial da Prefeitura nem da Câmara Municipal.</li>
          <li>
            Não faz propaganda eleitoral, não cria rankings partidários e não atribui notas a
            políticos.
          </li>
          <li>Não substitui serviços de emergência, ouvidorias ou protocolos oficiais.</li>
        </ul>
        <h2>Mesmos critérios para todos</h2>
        <p>
          Todos os agentes públicos são apresentados com os mesmos campos, as mesmas fontes e as
          mesmas regras. Representantes podem publicar esclarecimentos e solicitar correções, mas
          não alteram registros oficiais importados.
        </p>
        <h2>Quem mantém e como é financiado</h2>
        <p>
          {/* TODO(conteúdo): preencher com informações confirmadas pelo mantenedor antes do lançamento público. */}
          Informações sobre mantenedores e financiamento serão publicadas aqui antes do lançamento
          público.
        </p>
        <h2>Correções e contato</h2>
        <p>
          Encontrou um erro? Use a página <a href="/correcoes">Solicitar correção</a>. Questões de
          privacidade: consulte a <a href="/privacidade">Política de privacidade</a>.
        </p>
      </Prose>
    </>
  );
}
