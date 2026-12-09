import type { Metadata } from "next";
import Link from "next/link";
import { RETENTION_DAYS } from "@g360/shared";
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
        <h2>Contagem de visitas</h2>
        <p>
          Para saber quais páginas as pessoas mais leem e compartilham, contamos as visitas com o
          Umami, instalado no nosso próprio servidor. Ele não usa cookies, não guarda o endereço IP,
          não segue você entre sites e respeita a opção &ldquo;Não rastrear&rdquo; do navegador. Os
          números ficam só conosco e não são vendidos nem repassados. Links compartilhados pelo site
          levam um marcador de origem (por exemplo, <code>?origem=whatsapp</code>), igual para todo
          mundo, que não identifica ninguém.
        </p>
        <h2>Seus direitos (LGPD)</h2>
        <p>
          Em <Link href="/perfil/dados">Perfil › Seus dados</Link> você baixa uma cópia de tudo o
          que guardamos sobre você e pode excluir sua conta a qualquer momento.
        </p>
        <ul>
          <li>
            Na exclusão, apagamos nome, e-mail, bairro, senha, o que você acompanha, avisos, apoios,
            votos em consultas, perguntas ao Gravi, comentários e o que ainda não tinha sido
            publicado.
          </li>
          <li>
            Ideias, perguntas e problemas do bairro que já estavam publicados continuam no ar, sem o
            seu nome, assinados como “Conta excluída”, porque outras pessoas apoiaram ou acompanham.
          </li>
          <li>
            O registro de auditoria do painel (quem mudou o quê no conteúdo público) não é apagado;
            ele não guarda seu nome nem seu e-mail depois da exclusão.
          </li>
        </ul>
        <h2>Campanha Gravataí pela Vida (resgate voluntário)</h2>
        <ul>
          <li>
            A foto de apoio com moldura é montada no seu aparelho e não é enviada ao site. Ela só é
            enviada se você marcar a autorização específica para publicá-la no mural, e passa por
            moderação. Para contar apoiadores únicos guardamos apenas um código anônimo do aparelho.
          </li>
          <li>
            No abaixo-assinado pedimos nome, bairro e e-mail. O e-mail serve só para confirmar a
            assinatura: depois da confirmação ele é apagado e fica apenas um código que impede
            assinatura repetida. Assinaturas não confirmadas são apagadas 7 dias depois que o link
            vence.
          </li>
          <li>
            Seu nome só aparece no site e no relatório entregue à Câmara se você autorizar. Mapas e
            rankings da campanha mostram apenas totais por bairro, sem endereço, e bairros com menos
            de 3 assinaturas não têm o número divulgado.
          </li>
          <li>
            Você retira a assinatura e apaga os dados pelo link do e-mail de confirmação, e apaga um
            recado do mural pelo link recebido ao enviá-lo.
          </li>
        </ul>
        <h2>Por quanto tempo guardamos</h2>
        <ul>
          <li>Perguntas ao Gravi: {RETENTION_DAYS.aiQueries} dias.</li>
          <li>
            Registros de segurança (tentativas de login, acessos negados):{" "}
            {RETENTION_DAYS.securityEvents} dias, com o endereço IP só em hash.
          </li>
          <li>Avisos do site já lidos: {RETENTION_DAYS.readNotifications} dias.</li>
          <li>Sessões de login e códigos de verificação: apagados assim que vencem.</li>
          <li>Dados da conta: enquanto ela existir.</li>
        </ul>
        <h2>Canal de privacidade</h2>
        <p>
          {/* TODO(conteúdo): e-mail do encarregado de dados confirmado pelo mantenedor */}O contato
          do encarregado será publicado aqui.
        </p>
      </Prose>
    </>
  );
}
