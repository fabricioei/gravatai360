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

O serviço `backup` roda uma vez por dia (`BACKUP_HOUR_UTC`) e gera, criptografados com AES-256/PBKDF2 e a
`BACKUP_PASSPHRASE`:

- `backups/gravatai360-*.dump.enc`: banco inteiro (pg_dump custom);
- `backups/gravatai360-fotos-*.tar.enc`: fotos enviadas pelos cidadãos (volume do MinIO), se
  `BACKUP_INCLUDE_FILES=1`. A cópia é feita com o MinIO ligado; uma foto enviada no exato momento pode ficar
  para o backup do dia seguinte.

Arquivos com mais de `BACKUP_RETENTION_DAYS` dias são apagados do VPS. Guarde a `BACKUP_PASSPHRASE` fora do
VPS (sem ela, nenhum backup abre).

### Cópia fora do VPS (recomendado)

Preencha `OFFSITE_S3_*` no `.env.production` com um bucket compatível com S3 de outro provedor (AWS S3,
Cloudflare R2, Backblaze B2, Wasabi). Depois de cada backup, os arquivos são enviados com assinatura SigV4 e o
tamanho do objeto é conferido. Se o envio falhar, o backup conta como falho.

- Crie uma chave **só com permissão de gravar e ler** nesse bucket (sem apagar), para que um invasor do VPS
  não consiga apagar as cópias.
- A retenção no bucket é uma regra de ciclo de vida do próprio provedor (ex.: apagar após 90 dias).
- Exemplos de `OFFSITE_S3_ENDPOINT`: `https://s3.us-east-1.amazonaws.com`,
  `https://<conta>.r2.cloudflarestorage.com` (região `auto`), `https://s3.us-west-004.backblazeb2.com`.
- Os arquivos ficam em `<bucket>/<OFFSITE_S3_PREFIX>/`. Já vão criptografados; o provedor não lê o conteúdo.

### Aviso quando o backup falha

`BACKUP_HEARTBEAT_URL` recebe um GET a cada backup bem-sucedido e um GET em `<url>/fail` quando falha. Serviços
como healthchecks.io seguem esse formato e mandam e-mail quando o aviso não chega no prazo (configure lá
"a cada 1 dia, tolerância de 2 horas").

A situação da última execução também aparece em **Painel → Backup** (`/admin/backup`): resultado, horário,
arquivos e tamanhos, se a cópia externa foi enviada e se houve teste de restauração. O serviço grava um resumo
sem segredos no volume `backupstatus` (`status.json` e `last-ok.json`), montado só para leitura no site. O painel
avisa quando não há backup concluído nas últimas 26 horas.

### Teste de restauração automático

No dia `BACKUP_VERIFY_DAY` de cada mês (padrão 1), depois do backup, o banco do dia é restaurado num banco
temporário (`gravatai360_verify`), o serviço confere tabelas e migrações e apaga o banco temporário. Se falhar,
o backup conta como falho e o monitor é avisado.

### Comandos

```bash
# Testar a configuração agora (gera, envia, avisa o monitor):
docker compose -f docker-compose.prod.yml run --rm backup --now

# Restaurar o banco em um banco de teste (o script recusa restaurar sobre produção):
docker compose -f docker-compose.prod.yml run --rm -e TARGET_DB=gravatai360_restore_test \
  --entrypoint /bin/sh backup /scripts/restore.sh /backups/<arquivo>.dump.enc

# Restaurar as fotos em uma pasta vazia (não sobrescreve nada):
docker compose -f docker-compose.prod.yml run --rm -v "$PWD/fotos-restauradas:/restore" \
  --entrypoint /bin/sh backup /scripts/restore-files.sh /backups/<arquivo>.tar.enc /restore
```

Para trazer um arquivo do bucket de volta ao VPS, baixe-o pelo painel do provedor (ou com a CLI dele) para a
pasta `backups/` e use os comandos acima.

## Logs

Todos os serviços escrevem JSON em stdout (`docker compose logs`). Recomenda-se limitar o tamanho no
`/etc/docker/daemon.json` (`"log-opts": {"max-size": "20m", "max-file": "5"}`).

## Papéis

`pnpm grant-role -- <email> <PAPEL>` (via serviço `migrate`) para emergências; no dia a dia, use `/admin/usuarios`.
Tudo fica em `/admin/auditoria`.
