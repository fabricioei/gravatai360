#!/bin/sh
# Funções comuns do backup. Nenhuma delas imprime senhas ou chaves.

log() { echo "{\"event\":\"$1\"${2:+,$2}}"; }

encrypt_to() {
  # Lê da entrada padrão e grava "$1" criptografado (AES-256-CBC, PBKDF2 200 mil iterações).
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$1"
}

offsite_enabled() {
  [ -n "${OFFSITE_S3_ENDPOINT:-}" ] && [ -n "${OFFSITE_S3_BUCKET:-}" ]
}

# Envia um arquivo para um bucket compatível com S3 (AWS S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO
# em outra máquina) com assinatura SigV4 do próprio curl. As credenciais vão por um arquivo de configuração
# lido da entrada padrão, para não aparecerem na lista de processos.
offsite_upload() {
  file="$1"
  key="${OFFSITE_S3_PREFIX:-gravatai360}/$(basename "$file")"
  url="${OFFSITE_S3_ENDPOINT%/}/${OFFSITE_S3_BUCKET}/${key}"
  size=$(wc -c < "$file" | tr -d ' ')
  printf 'user = "%s:%s"\n' "$OFFSITE_S3_ACCESS_KEY" "$OFFSITE_S3_SECRET_KEY" | curl -K - -fsS \
    --retry 3 --retry-delay 15 --retry-all-errors --max-time "${OFFSITE_TIMEOUT_S:-3600}" \
    --aws-sigv4 "aws:amz:${OFFSITE_S3_REGION:-us-east-1}:s3" \
    -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" \
    -T "$file" -o /dev/null "$url" || return 1
  # Confere que o objeto chegou inteiro (tamanho igual ao do arquivo local).
  remote=$(printf 'user = "%s:%s"\n' "$OFFSITE_S3_ACCESS_KEY" "$OFFSITE_S3_SECRET_KEY" | curl -K - -fsS -I \
    --max-time 60 --aws-sigv4 "aws:amz:${OFFSITE_S3_REGION:-us-east-1}:s3" \
    -H "x-amz-content-sha256: UNSIGNED-PAYLOAD" "$url" \
    | tr -d '\r' | awk 'tolower($1)=="content-length:" {print $2}') || return 1
  if [ "$remote" != "$size" ]; then
    log offsite_size_mismatch "\"key\":\"$key\",\"local\":$size,\"remote\":\"$remote\""
    return 1
  fi
  log offsite_ok "\"key\":\"$key\",\"bytes\":$size"
}

# Aviso para um monitor externo de "batimento" (ex.: healthchecks.io): GET na URL em caso de sucesso e
# GET em URL/fail em caso de falha. Se o aviso não chegar no prazo, o monitor alerta por e-mail.
heartbeat() {
  [ -n "${BACKUP_HEARTBEAT_URL:-}" ] || return 0
  url="${BACKUP_HEARTBEAT_URL%/}"
  [ "$1" = ok ] || url="$url/fail"
  curl -fsS --retry 3 --max-time 20 -o /dev/null "$url" || log heartbeat_failed
}

# Situação da última execução, lida pelo painel (/admin/backup). Só nomes, tamanhos e horários: nenhum segredo.
# Uso: write_status ok|fail "<json dos arquivos>" offsite(true|false) verified(true|false)
write_status() {
  [ -n "${BACKUP_STATUS_FILE:-}" ] || return 0
  mkdir -p "$(dirname "$BACKUP_STATUS_FILE")"
  printf '{"result":"%s","at":"%s","files":[%s],"offsite":%s,"verified":%s,"retentionDays":%s}\n' \
    "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$2" "$3" "$4" "${BACKUP_RETENTION_DAYS:-14}" \
    > "$BACKUP_STATUS_FILE.tmp" && chmod 644 "$BACKUP_STATUS_FILE.tmp" && mv "$BACKUP_STATUS_FILE.tmp" "$BACKUP_STATUS_FILE" \
    || { log status_write_failed; return 0; }
  # Último sucesso guardado à parte: uma falha não apaga a informação do backup bom mais recente.
  if [ "$1" = ok ]; then cp "$BACKUP_STATUS_FILE" "$(dirname "$BACKUP_STATUS_FILE")/last-ok.json" || true; fi
}
