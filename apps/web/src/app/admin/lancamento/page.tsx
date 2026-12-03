import { Badge } from "@g360/ui";
import { prisma } from "@g360/database";
import {
  databaseLaunchChecks,
  environmentLaunchChecks,
  summarizeLaunchChecks,
  type LaunchCheck,
} from "@g360/database/launch-check";
import { getBackupStatus, isBackupStale } from "@/lib/backup-status";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Pronto para lançar?" };

/** Backup: só este processo (o site) lê a situação escrita pelo serviço de backup. */
async function backupChecks(): Promise<LaunchCheck[]> {
  const { configured, lastOk } = await getBackupStatus();
  const fresh = configured && !isBackupStale(lastOk);
  return [
    {
      id: "backup-recente",
      label: "Backup diário funcionando",
      ok: fresh,
      level: "bloqueia",
      detail: !configured
        ? "O site não recebe a situação do backup (BACKUP_STATUS_FILE)."
        : lastOk
          ? `Último sucesso: ${new Date(lastOk.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`
          : "Nenhum backup concluído ainda.",
    },
    {
      id: "backup-fora",
      label: "Cópia do backup fora do VPS",
      ok: Boolean(lastOk?.offsite),
      level: "bloqueia",
      detail: lastOk?.offsite
        ? "O último backup foi copiado para o bucket externo."
        : "Configure OFFSITE_S3_* (OPERATIONS.md) e rode backup --now.",
    },
    {
      id: "restauracao",
      label: "Restauração testada",
      ok: Boolean(lastOk?.verified),
      level: "recomendado",
      detail: lastOk?.verified
        ? "O teste de restauração passou."
        : "Ainda sem teste de restauração registrado (roda uma vez por mês ou com backup --now).",
    },
  ];
}

export default async function LaunchPage() {
  await requirePermission("settings.manage", "/admin/lancamento");
  const checks = [
    ...environmentLaunchChecks(),
    ...(await backupChecks()),
    ...(await databaseLaunchChecks(prisma)),
  ];
  const { ready, blocking, warnings } = summarizeLaunchChecks(checks);
  return (
    <div className="space-y-6">
      <h1 className="page-title">Pronto para lançar?</h1>
      <p className="text-sm text-muted-foreground">
        Confere o que dá para verificar de dentro do servidor. Nada aqui é alterado. O mesmo teste
        roda no VPS com <code className="font-mono text-xs">pnpm verificar-lancamento</code>.
      </p>
      <p
        role="status"
        className={`rounded-xl border p-3 text-sm ${ready ? "border-success/30 bg-success/10" : "border-warning/30 bg-warning/10"}`}
      >
        {ready
          ? `Nenhum item bloqueia o lançamento${warnings.length ? ` (${warnings.length} recomendação(ões) pendente(s))` : ""}.`
          : `${blocking.length} item(ns) ainda bloqueiam o lançamento.`}
      </p>
      <ul className="row-list text-sm">
        {checks.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{c.label}</p>
              <p className="break-words text-muted-foreground">{c.detail}</p>
            </div>
            <Badge tone={c.ok ? "success" : c.level === "bloqueia" ? "danger" : "warning"}>
              {c.ok ? "OK" : c.level === "bloqueia" ? "Falta" : "Recomendado"}
            </Badge>
          </li>
        ))}
      </ul>
      <section aria-labelledby="fora" className="space-y-2 text-sm">
        <h2 id="fora" className="text-lg font-semibold">
          Confira também fora do servidor
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>DNS do domínio e certificado HTTPS funcionando no endereço público.</li>
          <li>Monitor externo de /api/health com alerta por e-mail.</li>
          <li>Revisão jurídica da política de privacidade, dos termos e das diretrizes.</li>
          <li>Teste de intrusão básico e Lighthouse no celular depois do deploy.</li>
        </ul>
      </section>
    </div>
  );
}
