#!/usr/bin/env bash
# Imports the Mailpit SMTP credential and the LendLoop workflows into the running n8n container, then publishes them.
set -euo pipefail
cd "$(dirname "$0")/.."

n8n() { docker compose exec -T "$@"; }

# Mailpit accepts any login, so this credential holds no secret.
n8n -u root n8n sh -c 'cat > /tmp/lendloop-smtp.json <<JSON
[{"id":"LLMailpitSmtp001","name":"Mailpit SMTP","type":"smtp","data":{"user":"","password":"","host":"mailpit","port":1025,"secure":false,"disableStartTls":true}}]
JSON
chown node /tmp/lendloop-smtp.json'
n8n n8n n8n import:credentials --input=/tmp/lendloop-smtp.json
n8n -u root n8n rm -f /tmp/lendloop-smtp.json

n8n n8n n8n import:workflow --separate --input=/workflows
for id in LLErrorHandler01 LLRequestNotify1 LLOverdueRemind1; do
  n8n n8n n8n publish:workflow --id="$id"
done

docker compose restart n8n
echo "n8n workflows imported and published. Open http://localhost:5678"
