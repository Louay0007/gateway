#!/usr/bin/env bash
# Deploy the marketing publisher + listmonk stack to the app box.
#
#   ./marketing/vps/deploy.sh            # sync code, restart stack, run tests
#   ./marketing/vps/deploy.sh --no-restart
#
# WHAT IT SYNCS. The marketing/ folder only — this box holds no gateway code.
# `.env` is EXCLUDED, exactly like the gateway deploy: it lives only on the box,
# and `--delete` must never remove it. Same reason `state/history.jsonl` is
# excluded: it is runtime data (what has been posted), not source. `stack/` is
# excluded here and synced separately below, so `--delete` cannot wipe the
# box's own compose dir.
set -euo pipefail

HOST="${HOST:-app}"
DIR="${DIR:-/opt/marketing}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"   # repo root

echo "== sync code → ${HOST}:${DIR} =="
# node_modules is NOT synced: Playwright and its browser are installed on the
# box, because the browser build is platform-specific and a macOS tree would
# be dead weight (and a broken symlink) there.
rsync -az --delete \
  --exclude '.env' \
  --exclude 'node_modules/' \
  --exclude 'state/' \
  --exclude 'out/' \
  --exclude 'vps/' \
  --exclude 'stack/' \
  "${ROOT}/marketing/" "${HOST}:${DIR}/"

# vps/ itself goes to a subdir so compose and its config land beside .env.
echo "== sync stack → ${HOST}:${DIR}/stack =="
ssh "${HOST}" "mkdir -p ${DIR}/stack"
rsync -az --delete \
  --exclude '.env' \
  "${ROOT}/marketing/vps/" "${HOST}:${DIR}/stack/"

echo "== ensure .env exists =="
ssh "${HOST}" "test -f ${DIR}/stack/.env || { cp ${DIR}/stack/env.example ${DIR}/stack/.env && chmod 600 ${DIR}/stack/.env && echo 'CREATED empty .env — fill it before the stack will be complete'; }"

if [ "${1:-}" != "--no-restart" ]; then
  echo "== stack up =="
  ssh "${HOST}" "cd ${DIR}/stack && docker compose pull -q && docker compose up -d && docker compose ps"
fi

echo "== install publisher deps (Playwright + browser) =="
ssh "${HOST}" "cd ${DIR} && npm install --no-audit --no-fund --silent && npx --yes playwright install chromium --with-deps >/tmp/pw-install.log 2>&1 && echo 'playwright chromium ready'"

echo "== tests =="
ssh "${HOST}" "cd ${DIR} && node --test tests/*.test.ts"

echo "== done =="
