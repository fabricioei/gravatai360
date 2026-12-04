import { Badge } from "@g360/ui";
import { requirePermission } from "@/lib/authz";
import { emailVerificationRequired } from "@/lib/mail";
import { GRAVI_LIMITS, graviProvider } from "@/lib/gravi";
import { semanticConfig } from "@/lib/search";
import { summaryAiConfig, summaryProviderLabel } from "@/lib/summaries";

export const metadata = { title: "Configurações" };

/**
 * Visão somente leitura das integrações deste servidor. Segredos nunca aparecem: só "configurado" ou não.
 * Valores públicos (modelo, limites) são mostrados. Alterações são feitas no .env.production do VPS.
 */
type Item = { label: string; secret?: string; value?: string; note?: string };

const has = (k: string) => Boolean(process.env[k]?.trim());
const val = (k: string, fallback = "padrão do sistema") => process.env[k]?.trim() || fallback;

function groups(): { title: string; items: Item[] }[] {
  const summaryCfg = summaryAiConfig();
  return [
    {
      title: "Site e login",
      items: [
        { label: "Endereço público", value: val("SITE_URL", "não definido") },
        { label: "Segredo das sessões", secret: "BETTER_AUTH_SECRET" },
        { label: "Login com Google", secret: "GOOGLE_CLIENT_SECRET" },
        { label: "Login com Apple", secret: "APPLE_CLIENT_SECRET" },
        { label: "Envio de e-mails (SMTP)", secret: "SMTP_PASSWORD", note: val("SMTP_HOST", "") },
        {
          label: "Confirmação de e-mail no cadastro",
          value: emailVerificationRequired() ? "obrigatória" : "desligada",
        },
      ],
    },
    {
      title: "Gravi e IA",
      items: [
        { label: "Gravi respondendo com", value: graviProvider() ?? "desligado" },
        { label: "Chave da OpenAI", secret: "OPENAI_API_KEY" },
        { label: "Modelo", value: val("OPENAI_MODEL") },
        { label: "Chave da Anthropic", secret: "ANTHROPIC_API_KEY" },
        { label: "Agente OpenBot", secret: "OPENBOT_GRAVI_TOKEN" },
        { label: "Limite diário por pessoa", value: String(GRAVI_LIMITS.perUserPerDay) },
        { label: "Limite diário total", value: String(GRAVI_LIMITS.totalPerDay) },
        {
          label: "Busca por significado",
          value: semanticConfig() ? "ligada" : "desligada",
        },
        {
          label: "Resumos simples",
          value: summaryCfg
            ? `ligados, por ${summaryProviderLabel(summaryCfg)} (rascunho com revisão humana)`
            : "desligados",
        },
      ],
    },
    {
      title: "Armazenamento e filas",
      items: [
        { label: "Banco de dados", secret: "DATABASE_URL" },
        { label: "Redis (filas e limites)", secret: "REDIS_URL" },
        { label: "Armazenamento de fotos", secret: "S3_SECRET_KEY", note: val("S3_BUCKET", "") },
        {
          label: "Situação do backup",
          value: has("BACKUP_STATUS_FILE") ? "recebida (ver Backup)" : "não recebida",
        },
      ],
    },
  ];
}

export default async function AdminSettingsPage() {
  await requirePermission("settings.manage", "/admin/configuracoes");
  return (
    <div className="space-y-6">
      <h1 className="page-title">Configurações</h1>
      <p className="text-sm text-muted-foreground">
        Como este servidor está configurado. Senhas e chaves nunca aparecem, só se estão
        preenchidas. Para mudar, edite o <code className="font-mono text-xs">.env.production</code>{" "}
        no VPS e reinicie os serviços (DEPLOY.md).
      </p>
      {groups().map((g) => (
        <section key={g.title} aria-labelledby={`cfg-${g.title}`} className="space-y-2">
          <h2 id={`cfg-${g.title}`} className="text-lg font-semibold">
            {g.title}
          </h2>
          <dl className="row-list text-sm">
            {g.items.map((i) => (
              <div key={i.label} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <dt>{i.label}</dt>
                <dd className="text-right">
                  {i.secret ? (
                    <Badge tone={has(i.secret) ? "success" : "neutral"}>
                      {has(i.secret) ? "Configurado" : "Não configurado"}
                    </Badge>
                  ) : (
                    <span className="break-all font-mono text-xs">{i.value}</span>
                  )}
                  {i.note && (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{i.note}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
