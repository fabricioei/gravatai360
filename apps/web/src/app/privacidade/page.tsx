import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Privacidade"
        title="Política de privacidade"
        description="Minuta — requer revisão jurídica antes do lançamento público."
      />
      <Prose>
        <h2>Princípios</h2>
        <ul>
          <li>Consultar informações públicas não exige cadastro.</li>
          <li>Minimização: pedimos apenas nome de exibição, e-mail e senha. Bairro é opcional.</li>
          <li>
            Não coletamos CPF por padrão, não perguntamos em quem você votou e não criamos perfis
            ideológicos.
          </li>
          <li>Não vendemos nem compartilhamos dados pessoais para fins comerciais.</li>
          <li>
            Endereços IP são armazenados somente como hash, para segurança e prevenção de abuso.
          </li>
        </ul>
        <h2>Seus direitos (LGPD)</h2>
        <p>
          Você poderá exportar seus dados e excluir sua conta diretamente no perfil (funcionalidade
          prevista antes do lançamento público). Até lá, solicite pelo canal de privacidade.
        </p>
        <h2>Canal de privacidade</h2>
        <p>
          {/* TODO(conteúdo): e-mail do encarregado de dados confirmado pelo mantenedor */}O contato
          do encarregado será publicado aqui.
        </p>
      </Prose>
    </>
  );
}
