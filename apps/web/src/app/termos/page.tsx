import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Termos"
        title="Termos de uso e diretrizes da comunidade"
        description="Minuta — requer revisão jurídica antes do lançamento público."
      />
      <Prose>
        <h2>Natureza da plataforma</h2>
        <p>
          O Gravataí360 é independente e não representa a Prefeitura ou a Câmara Municipal.
          Protocolos gerados aqui são internos e não equivalem a protocolos oficiais. Manifestações
          em consultas são consultivas e não representam necessariamente a opinião de toda a
          população.
        </p>
        <h2>Diretrizes da comunidade</h2>
        <ul>
          <li>Críticas a decisões e atuações públicas são bem-vindas; ataques pessoais, não.</li>
          <li>
            Proibido: ameaças, assédio, discurso de ódio, spam e divulgação de dados pessoais.
          </li>
          <li>Acusações exigem fundamentação em documentos verificáveis.</li>
          <li>É proibido manipular participação (contas falsas, automação, mensagens em massa).</li>
        </ul>
        <h2>Emergências</h2>
        <p>
          O Gravataí360 não substitui serviços de emergência. Em caso de emergência, ligue 190, 192
          ou 193.
        </p>
      </Prose>
    </>
  );
}
