#!/bin/sh
# Backup diário: banco (pg_dump custom) e, se montado, o volume de fotos do MinIO, ambos criptografados
# (AES-256, PBKDF2). Mantém BACKUP_RETENTION_DAYS dias no VPS. Opcional: cópia para um bucket S3 fora do
# VPS (OFFSITE_S3_*), aviso a um monitor externo (BACKUP_HEARTBEAT_URL) e teste de restauração mensal
# (BACKUP_VERIFY_DAY). Restauração manual: infra/backup/restore.sh (ver OPERATIONS.md).
set -eu
. "$(dirname "$0")/lib.sh"

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "BACKUP_PASSPHRASE não definida; backup desativado." >&2
  exec sleep infinity
fi

BACKUP_DIR="${BACKUP_DIR_IN_CONTAINER:-/backups}"
FILES_DIR="${BACKUP_FILES_DIR:-/minio}"

STATUS_FILES=""
STATUS_OFFSITE=false
STATUS_VERIFIED=false

add_status_file() {
  STATUS_FILES="${STATUS_FILES:+$STATUS_FILES,}{\"name\":\"$(basename "$1")\",\"bytes\":$(wc -c < "$1" | tr -d ' ')}"
}

run_backup() {
  ts=$(date -u +%Y%m%dT%H%M%SZ)
  made=""
  STATUS_FILES=""
  STATUS_OFFSITE=false
  STATUS_VERIFIED=false

  out="$BACKUP_DIR/gravatai360-$ts.dump.enc"
  pg_dump --format=custom --no-owner | encrypt_to "$out.tmp"
  mv "$out.tmp" "$out"
  made="$out"
  add_status_file "$out"
  log backup_ok "\"file\":\"$out\",\"bytes\":$(wc -c < "$out" | tr -d ' ')"

  if [ "${BACKUP_INCLUDE_FILES:-1}" = 1 ] && [ -d "$FILES_DIR" ] && [ -n "$(ls -A "$FILES_DIR" 2>/dev/null)" ]; then
    fout="$BACKUP_DIR/gravatai360-fotos-$ts.tar.enc"
    tar -C "$FILES_DIR" -cf - . | encrypt_to "$fout.tmp"
    mv "$fout.tmp" "$fout"
    made="$made $fout"
    add_status_file "$fout"
    log backup_files_ok "\"file\":\"$fout\",\"bytes\":$(wc -c < "$fout" | tr -d ' ')"
  fi

  if offsite_enabled; then
    for f in $made; do
      offsite_upload "$f" || { log offsite_failed "\"file\":\"$f\""; return 1; }
    done
    STATUS_OFFSITE=true
  fi

  find "$BACKUP_DIR" \( -name 'gravatai360-*.dump.enc' -o -name 'gravatai360-fotos-*.tar.enc' \) \
    -mtime +"${BACKUP_RETENTION_DAYS:-14}" -print -delete

  # Zeros à esquerda saem antes do printf: "08" e "09" seriam lidos como octal inválido.
  verify_day=$(printf '%s' "${BACKUP_VERIFY_DAY:-}" | sed 's/^0*//')
  if [ -n "${BACKUP_VERIFY_DAY:-}" ] && [ "$(date -u +%d)" = "$(printf '%02d' "${verify_day:-0}")" ]; then
    /bin/sh "$(dirname "$0")/verify.sh" "$out" || { log verify_failed; return 1; }
    STATUS_VERIFIED=true
  fi
}

finish() {
  write_status "$1" "$STATUS_FILES" "$STATUS_OFFSITE" "$STATUS_VERIFIED"
  heartbeat "$1"
}

if [ "${1:-}" = "--now" ]; then
  # Execução única (para testar a configuração): docker compose ... run --rm backup --now
  if run_backup; then finish ok; else finish fail; exit 1; fi
  exit 0
fi

while true; do
  if [ "$(date -u +%H)" = "$(printf '%02d' "${BACKUP_HOUR_UTC:-6}")" ]; then
    if run_backup; then finish ok; else log backup_failed; finish fail; fi
    sleep 3700
  fi
  sleep 300
done
