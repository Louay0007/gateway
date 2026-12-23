#!/usr/bin/env bash
# Print the Penpot MCP key (access token, type=mcp) for a local profile, creating
# a fresh one if the profile has none. Needs the profile's login credentials.
#
#   PENPOT_EMAIL=admin@zaino.local PENPOT_PASSWORD=... ./scripts/penpot-mcp-token.sh
#   PENPOT_EMAIL=... PENPOT_PASSWORD=... ./scripts/penpot-mcp-token.sh --url
#
# --url prints the ready-to-use MCP client URL with ?userToken=<key>.
set -euo pipefail

BASE="${PENPOT_BASE_URL:-http://localhost:9001}"
EMAIL="${PENPOT_EMAIL:?set PENPOT_EMAIL}"
PASSWORD="${PENPOT_PASSWORD:?set PENPOT_PASSWORD}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT

rpc() { # method, json
  curl -sS -m 20 -b "$JAR" -X POST "$BASE/api/rpc/command/$1" \
    -H 'Content-Type: application/json' -H 'Accept: application/transit+json' \
    -d "${2:-{\}}"
}

curl -sS -m 20 -c "$JAR" -o /dev/null -X POST "$BASE/api/rpc/command/login-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

token_from() {
  python3 -c 'import sys,re; m=re.search(r"\"~:token\",\"([^\"]+)\"", sys.stdin.read()); print(m.group(1) if m else "")'
}

TOKEN="$(rpc get-current-mcp-token '{}' | token_from)"
if [[ -z "$TOKEN" ]]; then
  TOKEN="$(rpc create-access-token '{"name":"zaino-mcp","type":"mcp"}' | token_from)"
  rpc update-profile-props '{"props":{"mcp-enabled":true}}' >/dev/null
fi
[[ -n "$TOKEN" ]] || { echo "no MCP token returned" >&2; exit 1; }

if [[ "${1:-}" == "--url" ]]; then
  echo "$BASE/mcp/stream?userToken=$TOKEN"
else
  echo "$TOKEN"
fi
