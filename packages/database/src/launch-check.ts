/**
 * "Pronto para lançar?": confere no banco e na configuração os itens do docs/production-checklist.md que dá
 * para verificar sem olhar o servidor por fora. Usado pelo comando `pnpm verificar-lancamento` e pela página
 * /admin/lancamento. Só lê; nunca corrige nada sozinho.
 */
import { MFA_REQUIRED_ROLES } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";

export type CheckLevel = "bloqueia" | "recomendado";
export interface LaunchCheck {
  id: string;
  label: string;
  ok: boolean;
  level: CheckLevel;
  detail: string;
}

/** Tabelas que guardam a origem do dado: nenhuma pode ter registro de demonstração em produção. */
async function demoCounts(prisma: PrismaClient) {
  const where = { origin: "DEMO" as const };
  const entries = await Promise.all([
    prisma.sourceDocument.count({ where }).then((n) => ["documentos coletados", n] as const),
    prisma.representative.count({ where }).then((n) => ["representantes", n] as const),
    prisma.legislativeProject.count({ where }).then((n) => ["projetos de lei", n] as const),
    prisma.law.count({ where }).then((n) => ["leis", n] as const),
    prisma.decree.count({ where }).then((n) => ["decretos", n] as const),
    prisma.indicator.count({ where }).then((n) => ["indicadores", n] as const),
    prisma.procurement.count({ where }).then((n) => ["licitações", n] as const),
    prisma.contract.count({ where }).then((n) => ["contratos", n] as const),
    prisma.feedEvent.count({ where }).then((n) => ["atualizações", n] as const),
  ]);
  return entries.filter(([, n]) => n > 0);
}

export async function databaseLaunchChecks(prisma: PrismaClient): Promise<LaunchCheck[]> {
  const checks: LaunchCheck[] = [];

  const demo = await demoCounts(prisma);
  checks.push({
    id: "sem-dados-de-teste",
    label: "Nenhum dado de demonstração no banco",
    ok: demo.length === 0,
    level: "bloqueia",
    detail:
      demo.length === 0
        ? "Nenhum registro com origem DEMO."
        : `Há dados de demonstração em: ${demo.map(([t, n]) => `${t} (${n})`).join(", ")}.`,
  });

  const admins = await prisma.user.findMany({
    where: {
      deletedAt: null,
      roles: { some: { roleKey: { in: [...MFA_REQUIRED_ROLES] } } },
    },
    select: { twoFactorEnabled: true, roles: { select: { roleKey: true } } },
  });
  const superadmins = admins.filter((a) => a.roles.some((r) => r.roleKey === "SUPERADMIN"));
  checks.push({
    id: "superadmin",
    label: "Superadministrador criado com verificação em duas etapas",
    ok: superadmins.some((a) => a.twoFactorEnabled),
    level: "bloqueia",
    detail:
      superadmins.length === 0
        ? "Nenhuma conta com papel SUPERADMIN. Crie a conta no site e rode grant-role (DEPLOY.md)."
        : superadmins.some((a) => a.twoFactorEnabled)
          ? `${superadmins.length} superadministrador(es), com MFA ativo.`
          : "O superadministrador ainda não ativou a verificação em duas etapas.",
  });
  const withoutMfa = admins.filter((a) => !a.twoFactorEnabled).length;
  checks.push({
    id: "equipe-mfa",
    label: "Toda a equipe do painel com verificação em duas etapas",
    ok: withoutMfa === 0,
    level: "recomendado",
    detail:
      withoutMfa === 0
        ? `${admins.length} pessoa(s) com acesso ao painel, todas com MFA.`
        : `${withoutMfa} pessoa(s) com papel de painel ainda sem MFA (o painel exige antes de abrir).`,
  });

  const [projects, sessions, representatives] = await Promise.all([
    prisma.legislativeProject.count({ where: { origin: { not: "DEMO" } } }),
    prisma.legislativeSession.count(),
    prisma.representative.count({ where: { status: "PUBLISHED", origin: { not: "DEMO" } } }),
  ]);
  checks.push({
    id: "representantes",
    label: "Prefeito e vereadores publicados",
    ok: representatives > 0,
    level: "bloqueia",
    detail:
      representatives > 0
        ? `${representatives} representante(s) publicado(s).`
        : "Nenhum representante publicado. Importe os dados do TSE e revise no painel.",
  });
  checks.push({
    id: "integracao-legislativa",
    label: "Pelo menos uma fonte legislativa com dados reais",
    ok: projects + sessions > 0,
    level: "bloqueia",
    detail:
      projects + sessions > 0
        ? `${projects} projeto(s) de lei e ${sessions} sessão(ões) da Câmara no banco.`
        : "Nenhum projeto de lei nem sessão da Câmara carregados.",
  });

  const financial = await prisma.collectionRun.findFirst({
    where: { status: { in: ["SUCCEEDED", "PARTIAL"] }, job: { agent: "financeiro" } },
    orderBy: { finishedAt: "desc" },
    select: { finishedAt: true, job: { select: { name: true } } },
  });
  checks.push({
    id: "integracao-financeira",
    label: "Pelo menos uma coleta financeira concluída",
    ok: Boolean(financial),
    level: "bloqueia",
    detail: financial
      ? `Última: ${financial.job.name} em ${financial.finishedAt?.toISOString().slice(0, 10) ?? "data não registrada"}.`
      : "Nenhuma coleta do SICONFI concluída. Ligue as tarefas em /admin/agentes e rode a coleta.",
  });

  const procurement = await prisma.collectionRun.findFirst({
    where: { status: { in: ["SUCCEEDED", "PARTIAL"] }, job: { agent: "licitacoes" } },
    select: { id: true },
  });
  checks.push({
    id: "integracao-licitacoes",
    label: "Licitações e contratos coletados",
    ok: Boolean(procurement),
    level: "recomendado",
    detail: procurement
      ? "Há coleta concluída do PNCP ou do LicitaCon."
      : "Nenhuma coleta de licitações concluída ainda.",
  });

  return checks;
}

type Env = Record<string, string | undefined>;

/** Itens de configuração que o processo atual enxerga (site, worker ou o container de migração). */
export function environmentLaunchChecks(env: Env = process.env): LaunchCheck[] {
  const secret = env.BETTER_AUTH_SECRET ?? "";
  const url = env.BETTER_AUTH_URL ?? env.SITE_URL ?? "";
  const weakSecret = secret.length < 32 || /^(dev|ci|change|troque|test)/i.test(secret);
  return [
    {
      id: "segredo-login",
      label: "Segredo de login forte",
      ok: !weakSecret,
      level: "bloqueia",
      detail: weakSecret
        ? "BETTER_AUTH_SECRET vazio, curto ou de exemplo. Gere com: openssl rand -base64 32"
        : "Configurado (32 caracteres ou mais).",
    },
    {
      id: "https",
      label: "Endereço do site com HTTPS",
      ok: url.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(url),
      level: "bloqueia",
      detail: url ? `Endereço configurado: ${url}` : "BETTER_AUTH_URL/SITE_URL não configurado.",
    },
    {
      id: "modo-producao",
      label: "Rodando em modo de produção",
      ok: env.NODE_ENV === "production",
      level: "bloqueia",
      detail: `NODE_ENV=${env.NODE_ENV ?? "(vazio)"}`,
    },
    {
      id: "email",
      label: "Envio de e-mails (confirmação de cadastro e troca de senha)",
      ok: Boolean(env.SMTP_HOST?.trim()) && env.EMAIL_VERIFICATION !== "off",
      level: "bloqueia",
      detail: !env.SMTP_HOST?.trim()
        ? "SMTP_* vazio: ninguém consegue recuperar a senha e os e-mails não são confirmados."
        : env.EMAIL_VERIFICATION === "off"
          ? "SMTP configurado, mas a confirmação de e-mail está desligada (EMAIL_VERIFICATION=off)."
          : `SMTP configurado (${env.SMTP_HOST}); confirmação de e-mail obrigatória.`,
    },
    {
      id: "armazenamento-fotos",
      label: "Armazenamento de fotos (MinIO/S3)",
      ok: Boolean(env.S3_ENDPOINT && env.S3_ACCESS_KEY && env.S3_SECRET_KEY),
      level: "recomendado",
      detail:
        env.S3_ENDPOINT && env.S3_ACCESS_KEY
          ? "Configurado."
          : "Sem S3: as fotos ficam no disco do container e somem ao recriá-lo.",
    },
  ];
}

export function summarizeLaunchChecks(checks: LaunchCheck[]) {
  const blocking = checks.filter((c) => !c.ok && c.level === "bloqueia");
  const warnings = checks.filter((c) => !c.ok && c.level === "recomendado");
  return { ready: blocking.length === 0, blocking, warnings };
}
