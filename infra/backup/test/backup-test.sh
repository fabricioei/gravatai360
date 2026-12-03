#!/bin/sh
# Teste dos scripts de backup contra um PostgreSQL de teste e um S3 falso que confere a assinatura (moto).
# Requer: pg_dump/pg_restore/psql, openssl, curl e um python com "moto[server]" e boto3.
# Uso: PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=<banco migrado e com seed> PYTHON=python3 \
#        sh infra/backup/test/backup-test.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
scripts=$(dirname "$here")
work=$(mktemp -d)
PY="${PYTHON:-python3}"
port="${MOTO_PORT:-5055}"
fail() { echo "FALHOU: $*" >&2; exit 1; }

INITIAL_NO_AUTH_ACTION_COUNT=4 "$PY" -m moto.server -p "$port" >"$work/moto.log" 2>&1 &
moto_pid=$!
trap 'kill $moto_pid 2>/dev/null || true; rm -rf "$work"' EXIT
i=0
# Espera a porta abrir sem fazer requisições (as 4 primeiras sem assinatura ficam para o s3-setup.py).
until "$PY" -c "import socket,sys; socket.create_connection(('127.0.0.1', int(sys.argv[1])), 1)" "$port" 2>/dev/null; do
  i=$((i + 1)); [ $i -lt 50 ] || fail "moto não subiu"; sleep 0.2
done
set -- $("$PY" "$here/s3-setup.py" "http://127.0.0.1:$port" backups-teste)
key="$1"; secret="$2"

# Monitor de batimento falso: registra as URLs chamadas.
"$PY" - "$work/hb.log" <<'PYEOF' &
import http.server, sys
log = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        open(log, "a").write(self.path + "\n"); self.send_response(200); self.end_headers()
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 5056), H).serve_forever()
PYEOF
hb_pid=$!
trap 'kill $moto_pid $hb_pid 2>/dev/null || true; rm -rf "$work" 2>/dev/null || true' EXIT
sleep 0.5

mkdir -p "$work/backups" "$work/minio/gravatai360/fotos"
echo "foto de teste" > "$work/minio/gravatai360/fotos/a.jpg"

export BACKUP_PASSPHRASE="senha-de-teste-123" BACKUP_DIR_IN_CONTAINER="$work/backups" BACKUP_FILES_DIR="$work/minio"
export OFFSITE_S3_ENDPOINT="http://127.0.0.1:$port" OFFSITE_S3_BUCKET=backups-teste OFFSITE_S3_PREFIX=teste
export OFFSITE_S3_ACCESS_KEY="$key" OFFSITE_S3_SECRET_KEY="$secret"
export BACKUP_HEARTBEAT_URL="http://127.0.0.1:5056/ping/abc" BACKUP_VERIFY_DAY="$(date -u +%d)"
export VERIFY_DB=gravatai360_verify_teste
export BACKUP_STATUS_FILE="$work/status/status.json"

echo "1) backup completo: banco + fotos + cópia S3 + teste de restauração + aviso"
sh "$scripts/backup-loop.sh" --now > "$work/run1.log" 2>&1 || { cat "$work/run1.log"; fail "backup --now"; }
cat "$work/run1.log"
dump=$(ls "$work/backups"/gravatai360-2*.dump.enc)
fotos=$(ls "$work/backups"/gravatai360-fotos-*.tar.enc)
grep -q '"event":"offsite_ok"' "$work/run1.log" || fail "sem offsite_ok"
[ "$(grep -c '"event":"offsite_ok"' "$work/run1.log")" = 2 ] || fail "esperava 2 envios"
grep -q '"event":"verify_ok"' "$work/run1.log" || fail "sem verify_ok"
grep -qx "/ping/abc" "$work/hb.log" || fail "aviso de sucesso não chegou"
"$PY" - "$port" "$key" "$secret" "$(basename "$dump")" "$(wc -c < "$dump")" <<'PYEOF' || fail "objeto não confere no S3"
import boto3, sys
port, key, secret, name, size = sys.argv[1:]
s3 = boto3.client("s3", endpoint_url=f"http://127.0.0.1:{port}", region_name="us-east-1",
                  aws_access_key_id=key, aws_secret_access_key=secret)
head = s3.head_object(Bucket="backups-teste", Key=f"teste/{name}")
assert head["ContentLength"] == int(size), (head["ContentLength"], size)
PYEOF
psql -d postgres -tA -c "SELECT 1 FROM pg_database WHERE datname = '$VERIFY_DB'" | grep -q 1 && fail "banco temporário ficou"
"$PY" - "$BACKUP_STATUS_FILE" "$(basename "$dump")" <<'PYEOF' || fail "status do backup inválido"
import json, sys
s = json.load(open(sys.argv[1]))
assert s["result"] == "ok" and s["offsite"] is True and s["verified"] is True, s
assert [f["name"] for f in s["files"]][0] == sys.argv[2] and len(s["files"]) == 2, s
assert json.load(open(sys.argv[1].replace("status.json", "last-ok.json"))) == s
PYEOF

echo "2) o arquivo é criptografado e restaura (fotos)"
grep -q "foto de teste" "$fotos" && fail "fotos em texto claro"
sh "$scripts/restore-files.sh" "$fotos" "$work/restaurado"
cmp "$work/minio/gravatai360/fotos/a.jpg" "$work/restaurado/gravatai360/fotos/a.jpg" || fail "foto restaurada difere"
sh "$scripts/restore-files.sh" "$fotos" "$work/restaurado" 2>/dev/null && fail "restaurou sobre pasta não vazia"

echo "3) chave S3 errada: falha e avisa o monitor com /fail"
: > "$work/hb.log"
OFFSITE_S3_SECRET_KEY="errada" BACKUP_VERIFY_DAY="" sh "$scripts/backup-loop.sh" --now > "$work/run2.log" 2>&1 \
  && fail "devia falhar com chave errada"
grep -q '"event":"offsite_failed"' "$work/run2.log" || { cat "$work/run2.log"; fail "sem offsite_failed"; }
grep -qx "/ping/abc/fail" "$work/hb.log" || fail "aviso de falha não chegou"
grep -q "errada" "$work/run2.log" && fail "segredo apareceu no log"
grep -q '"result":"fail"' "$BACKUP_STATUS_FILE" || fail "status não registrou a falha"
grep -q '"result":"ok"' "$work/status/last-ok.json" || fail "falha apagou o último sucesso"
grep -q "errada" "$BACKUP_STATUS_FILE" && fail "segredo apareceu no status"

echo "4) teste de restauração recusa o banco de produção"
VERIFY_DB="$PGDATABASE" sh "$scripts/verify.sh" "$dump" 2>/dev/null && fail "verify aceitou o banco de produção"

echo "5) sem BACKUP_PASSPHRASE nada é gerado nem enviado (o serviço fica parado)"
before=$(ls "$work/backups" | wc -l)
rc=0; BACKUP_PASSPHRASE="" timeout 3 sh "$scripts/backup-loop.sh" --now >/dev/null 2>&1 || rc=$?
[ "$rc" = 124 ] || fail "esperava o serviço parado (rc=$rc)"
[ "$(ls "$work/backups" | wc -l)" = "$before" ] || fail "gerou arquivo sem senha"

if [ -n "${BACKUP_TEST_IMAGE:-}" ]; then
  echo "6) dentro da imagem do VPS ($BACKUP_TEST_IMAGE): curl e openssl dela enviam e restauram"
  mkdir -p "$work/img-backups"; chmod 777 "$work/img-backups"
  docker run --rm --network host -v "$scripts:/scripts:ro" -v "$work/img-backups:/backups" \
    -v "$work/minio:/minio:ro" --entrypoint /bin/sh \
    -e PGHOST=127.0.0.1 -e PGUSER -e PGPASSWORD -e PGDATABASE -e BACKUP_PASSPHRASE -e VERIFY_DB \
    -e OFFSITE_S3_ENDPOINT -e OFFSITE_S3_BUCKET -e OFFSITE_S3_PREFIX -e OFFSITE_S3_ACCESS_KEY -e OFFSITE_S3_SECRET_KEY \
    -e BACKUP_HEARTBEAT_URL -e BACKUP_VERIFY_DAY \
    "$BACKUP_TEST_IMAGE" /scripts/backup-loop.sh --now > "$work/run3.log" 2>&1 || { cat "$work/run3.log"; fail "imagem"; }
  cat "$work/run3.log"
  [ "$(grep -c '"event":"offsite_ok"' "$work/run3.log")" = 2 ] || fail "imagem: esperava 2 envios"
  grep -q '"event":"verify_ok"' "$work/run3.log" || fail "imagem: sem verify_ok"
fi

echo "OK: todos os testes de backup passaram."
