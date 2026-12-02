import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Notificações" };

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Notificações"
      title="Notificações"
      description="Receba avisos sobre representantes, projetos, impostos, licitações, obras e bairros que você acompanha."
      phase={5}
      planned={[
        "Aplicação web e Web Push",
        "E-mail",
        "WhatsApp oficial, quando configurado",
        "Frequência imediata, resumo diário ou semanal",
        "Descadastramento simples",
      ]}
      dependsOn={[
        "Servidor SMTP",
        "Chaves VAPID para Web Push",
        "Conta do WhatsApp Business (Meta), opcional",
      ]}
    />
  );
}
