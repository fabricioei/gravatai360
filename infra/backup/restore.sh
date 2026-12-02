#!/bin/sh
# Restaura um backup criptografado em um banco DE TESTE (nunca sobre produção sem decisão explícita).
# Uso (no VPS):
#   docker compose -f docker-compose.prod.yml run --rm -e TARGET_DB=gravatai360_restore_test \
#     --entrypoint /bin/sh backup /scripts/restore.sh /backups/gravatai360-AAAAMMDDTHHMMSSZ.dump.enc
set -eu
file="$1"
target="${TARGET_DB:-gravatai360_restore_test}"
if [ "$target" = "${PGDATABASE:-}" ]; then
  echo "Recusado: TARGET_DB igual ao banco de produção." >&2
  exit 1
fi
psql -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$target\"" -c "CREATE DATABASE \"$target\""
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$file" | pg_restore --no-owner -d "$target"
psql -d "$target" -t -c "SELECT 'usuarios=' || count(*) FROM users" -c "SELECT 'fontes=' || count(*) FROM public_sources"
echo "Restauração de teste concluída em $target."
