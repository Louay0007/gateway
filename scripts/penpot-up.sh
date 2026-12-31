#!/usr/bin/env bash
# Penpot 2.20 self-host + Zaino/GhostCLI bridge.
#
#   penpot/docker-compose.yaml   upstream Penpot 2.20 stack, unmodified
#   docker-compose.zaino.yml     override: ports, secret key, next to the gateway
#   penpot/.env.penpot           generated secrets (gitignored)
#
# Usage:
#   ./scripts/penpot-up.sh            # generate env, start stack, print endpoints
#   ./scripts/penpot-up.sh --down     # stop
#   ./scripts/penpot-up.sh --logs     # tail backend logs
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PENPOT_DIR="$ROOT/penpot"
ENV_FILE="$PENPOT_DIR/.env.penpot"

compose() {
  docker compose \
    -p penpot \
    --env-file "$ENV_FILE" \
    -f "$PENPOT_DIR/docker-compose.yaml" \
    -f "$ROOT/docker-compose.zaino.yml" \
    --project-directory "$PENPOT_DIR" \
    "$@"
}

ensure_env() {
  if [[ -f "$ENV_FILE" ]]; then
    return
  fi
  local secret
  secret="$(python3 -c 'import secrets; print(secrets.token_urlsafe(64))')"
  cat > "$ENV_FILE" <<EOF
# generated $(date -u +%FT%TZ) — never commit
PENPOT_VERSION=2.20
# 512-bit master key. Rotating invalidates sessions, invitations, MCP keys.
PENPOT_SECRET_KEY=$secret
# Public origin users hit. localhost for local; set to https://penpot.example.com in prod.
PENPOT_PUBLIC_URI=http://localhost:9001
# Where the gateway's /v1 lives (used by the admin console AI link-out only).
ZAINO_GATEWAY_URL=http://host.docker.internal:8080
EOF
  chmod 600 "$ENV_FILE"
}

case "${1:-up}" in
  --down|down)
    compose down
    ;;
  --logs|logs)
    compose logs -f --tail=200 penpot-backend penpot-frontend penpot-mcp
    ;;
  --status|status)
    compose ps
    ;;
  *)
    ensure_env
    mkdir -p "$PENPOT_DIR"
    touch "$PENPOT_DIR/mailpit.db" 2>/dev/null || true
    compose up -d
    echo
    echo "Penpot UI      http://localhost:9001"
    echo "Mailpit        http://localhost:8026   (registration/invite mail)"
    echo "MCP (HTTP)     http://localhost:4401/mcp"
    echo "MCP (plugin ws) ws://localhost:4402"
    echo
    echo "Create the first admin (no email needed, already verified):"
    echo "  docker exec -it penpot-penpot-backend-1 python3 manage.py create-profile"
    ;;
esac
