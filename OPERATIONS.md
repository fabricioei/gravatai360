# Operação

## Saúde

- Web: `GET /api/health` (usado pelo Caddy e pelo healthcheck do Docker).
- Worker: `GET http://worker:8081/health` e `/metrics` (contagem das filas) — apenas na rede interna.
- Página pública `/status`: última consulta, última atualização efetiva e próxima execução por fonte.
- Painel `/admin`: execuções com falha nas últimas 24h, correções e moderação pendentes, eventos de segurança.

## Filas e agentes

11 filas (uma por agente) + `dead-letter`. Retry: 5 tentativas com backoff exponencial (30 s → 8 min). Esgotadas
as tentativas, a tarefa vai para a DLQ para análise. O worker sincroniza a cada 60 s as tarefas configuradas no
painel (`collection_jobs`) com agendadores persistentes no Redis; pausar no painel remove o agendamento.
Intervalo mínimo de 60 s por tarefa e limite de 10 tarefas/min por fila. Detalhes em [docs/agents.md](docs/agents.md).

## Backups

O serviço `backup` gera diariamente (`BACKUP_HOUR_UTC`) `backups/gravatai360-*.dump.enc` (pg_dump custom +
AES-256/PBKDF2) e remove arquivos com mais de `BACKUP_RETENTION_DAYS` dias. **Copie os backups para fora do
VPS.** Guarde a `BACKUP_PASSPHRASE` em local separado.

Teste de restauração (mensal, em banco separado — o script recusa restaurar sobre produção):

```bash
docker compose -f docker-compose.prod.yml run --rm -e TARGET_DB=gravatai360_restore_test \
  --entrypoint /bin/sh backup /scripts/restore.sh /backups/<arquivo>.dump.enc
```

## Logs

Todos os serviços escrevem JSON em stdout (`docker compose logs`). Recomenda-se limitar o tamanho no
`/etc/docker/daemon.json` (`"log-opts": {"max-size": "20m", "max-file": "5"}`).

## Papéis

`pnpm grant-role -- <email> <PAPEL>` (via serviço `migrate`) para emergências; no dia a dia, use `/admin/usuarios`.
Tudo fica em `/admin/auditoria`.
