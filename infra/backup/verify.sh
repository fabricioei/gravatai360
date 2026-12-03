#!/bin/sh
# Teste de restauração: restaura o backup em um banco temporário, confere que as tabelas principais têm
# linhas e apaga o banco temporário. Nunca toca no banco de produção.
# Uso: /scripts/verify.sh /backups/gravatai360-AAAAMMDDTHHMMSSZ.dump.enc
set -eu
. "$(dirname "$0")/lib.sh"
file="$1"
target="${VERIFY_DB:-gravatai360_verify}"
if [ "$target" = "${PGDATABASE:-}" ]; then
  echo "Recusado: VERIFY_DB igual ao banco de produção." >&2
  exit 1
fi
cleanup() { psql -d postgres -q -c "DROP DATABASE IF EXISTS \"$target\"" >/dev/null 2>&1 || true; }
trap cleanup EXIT
psql -d postgres -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$target\"" -c "CREATE DATABASE \"$target\""
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$file" \
  | pg_restore --no-owner --exit-on-error -d "$target"
tables=$(psql -d "$target" -tA -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
migrations=$(psql -d "$target" -tA -c "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL")
municipalities=$(psql -d "$target" -tA -c "SELECT count(*) FROM municipalities")
if [ "$tables" -lt 10 ] || [ "$migrations" -lt 1 ] || [ "$municipalities" -lt 1 ]; then
  log verify_bad "\"tables\":$tables,\"migrations\":$migrations,\"municipalities\":$municipalities"
  exit 1
fi
log verify_ok "\"file\":\"$file\",\"tables\":$tables,\"migrations\":$migrations"
