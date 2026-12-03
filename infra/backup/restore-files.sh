#!/bin/sh
# Restaura o backup das fotos (volume do MinIO) em uma pasta vazia. Não sobrescreve nada.
# Uso: /scripts/restore-files.sh /backups/gravatai360-fotos-AAAAMMDDTHHMMSSZ.tar.enc /restore
set -eu
file="$1"
dest="${2:-/restore}"
mkdir -p "$dest"
if [ -n "$(ls -A "$dest" 2>/dev/null)" ]; then
  echo "Recusado: $dest não está vazia." >&2
  exit 1
fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$file" | tar -C "$dest" -xf -
echo "Fotos restauradas em $dest ($(find "$dest" -type f | wc -l | tr -d ' ') arquivos)."
