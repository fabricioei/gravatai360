import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";

export const metadata: Metadata = {
  title: "Metodologia",
  description: "Como coletamos, validamos, calculamos e publicamos as informações.",
};

export default function MethodologyPage() {
  return (
    <>
      <PageHeader eyebrow="Metodologia" title="Como trabalhamos com os dados" />
      <Prose>
        <h2>Coleta</h2>
        <p>
          Priorizamos, nesta ordem: APIs oficiais, dados abertos estruturados, arquivos (CSV, XLSX,
          JSON, XML), feeds oficiais, documentos PDF e, quando permitido, páginas públicas. Não
          contornamos autenticação, CAPTCHA ou controles de acesso. Quando uma fonte não permite
          automação, usamos importação manual auditável.
        </p>
        <h2>Rastreabilidade</h2>
        <p>
          Cada registro importado guarda identificador externo, fonte, URL original, datas de
          publicação, coleta e atualização, hash do conteúdo, versão, estado de validação e os dados
          originais. Quando a origem muda, preservamos a versão anterior e registramos as
          diferenças. Nada é apagado silenciosamente.
        </p>
        <h2>Estados editoriais</h2>
        <ul>
          <li>Importado → Em validação → Validado → Aguardando revisão humana → Publicado</li>
          <li>Corrigido e Arquivado preservam o histórico</li>
        </ul>
        <h2>Valores e cálculos</h2>
        <p>
          Valores monetários são armazenados como decimais exatos. Distinguimos valor previsto,
          arrecadado, empenhado, liquidado e pago, e evitamos dupla contagem de transferências e
          totais consolidados. Cálculos são feitos por funções determinísticas e testadas — nunca
          por modelos de linguagem.
        </p>
        <h2>Inteligência artificial</h2>
        <p>
          A IA é usada para resumir e explicar documentos em linguagem simples, sempre com link para
          o documento oficial. Ela não inventa dados, informa quando não sabe, não atribui
          motivações a agentes públicos e não publica acusações. Interpretações sensíveis passam por
          revisão humana.
        </p>
        <h2>Atualização</h2>
        <p>
          Os agentes de coleta consultam as fontes periodicamente, respeitando os limites de cada
          uma. Isso não garante atualização instantânea: a página <a href="/status">Status</a>{" "}
          mostra a última consulta e a última atualização efetiva de cada fonte.
        </p>
      </Prose>
    </>
  );
}
