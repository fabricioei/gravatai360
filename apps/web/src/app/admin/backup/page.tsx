import { Badge } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { getBackupStatus, isBackupStale, type BackupStatus } from "@/lib/backup-status";

export const metadata = { title: "Backup" };

const size = (b: number) =>
  b >= 1024 ** 3
    ? `${(b / 1024 ** 3).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} GB`
    : b >= 1024 ** 2
      ? `${(b / 1024 ** 2).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
      : `${Math.ceil(b / 1024).toLocaleString("pt-BR")} KB`;

function Run({ title, s }: { title: string; s: BackupStatus }) {
  return (
    <section
      aria-label={title}
      className="space-y-3 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{title}</h2>
        <Badge tone={s.result === "ok" ? "success" : "danger"}>
          {s.result === "ok" ? "Concluído" : "Falhou"}
        </Badge>
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Quando</dt>
          <dd>{formatDateTime(s.at)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Cópia fora do VPS</dt>
          <dd>{s.offsite ? "Enviada" : "Não enviada (não configurada ou falhou)"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Teste de restauração</dt>
          <dd>{s.verified ? "Feito nesta execução e aprovado" : "Não feito nesta execução"}</dd>
        </div>
        {s.retentionDays && (
          <div>
            <dt className="text-xs text-muted-foreground">Retenção no VPS</dt>
            <dd>{s.retentionDays} dias</dd>
          </div>
        )}
      </dl>
      {s.files.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border text-sm">
          {s.files.map((f) => (
            <li key={f.name} className="flex flex-wrap justify-between gap-2 p-2">
              <span className="break-all font-mono text-xs">{f.name}</span>
              <span className="tabular-nums text-muted-foreground">{size(f.bytes)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function AdminBackupPage() {
  await requirePermission("security.read", "/admin/backup");
  const { configured, last, lastOk } = await getBackupStatus();
  const stale = isBackupStale(lastOk);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Backup</h1>
      {!configured ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm">
          Este ambiente não recebe a situação do backup (variável BACKUP_STATUS_FILE ausente). Em
          produção, o Docker Compose liga o serviço de backup a esta página.
        </p>
      ) : !last ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          Nenhuma execução registrada ainda. O backup roda uma vez por dia (BACKUP_HOUR_UTC). Para
          testar agora no VPS:{" "}
          <code className="font-mono text-xs">docker compose … run --rm backup --now</code>. Sem
          BACKUP_PASSPHRASE o serviço fica parado.
        </p>
      ) : (
        <>
          {stale && (
            <p
              role="alert"
              className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm font-medium"
            >
              Não há backup concluído nas últimas 26 horas. Veja os registros do serviço:{" "}
              <code className="font-mono text-xs">docker compose logs backup</code>.
            </p>
          )}
          <Run title="Última execução" s={last} />
          {lastOk && last.result !== "ok" && <Run title="Último backup concluído" s={lastOk} />}
        </>
      )}
      <p className="text-sm text-muted-foreground">
        Os arquivos são criptografados (AES-256) antes de sair do banco. Esta página mostra só
        nomes, tamanhos e horários. Restauração e configuração da cópia externa: OPERATIONS.md.
      </p>
    </div>
  );
}
