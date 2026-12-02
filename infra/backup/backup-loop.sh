#!/bin/sh
# Backup diário do PostgreSQL: pg_dump (formato custom) → criptografia AES-256 (openssl, PBKDF2).
# Mantém BACKUP_RETENTION_DAYS dias. Restauração: infra/backup/restore.sh (ver OPERATIONS.md).
set -eu

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "BACKUP_PASSPHRASE não definida; backup desativado." >&2
  exec sleep infinity
fi

run_backup() {
  ts=$(date -u +%Y%m%dT%H%M%SZ)
  out="/backups/gravatai360-$ts.dump.enc"
  pg_dump --format=custom --no-owner | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$out.tmp"
  mv "$out.tmp" "$out"
  echo "{\"event\":\"backup_ok\",\"file\":\"$out\",\"bytes\":$(wc -c < "$out")}"
  find /backups -name 'gravatai360-*.dump.enc' -mtime +"${BACKUP_RETENTION_DAYS:-14}" -print -delete
}

while true; do
  if [ "$(date -u +%H)" = "$(printf '%02d' "${BACKUP_HOUR_UTC:-6}")" ]; then
    run_backup || echo "{\"event\":\"backup_failed\"}" >&2
    sleep 3700
  fi
  sleep 300
done
