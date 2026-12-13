#!/usr/bin/env bash
# Mint a scoped tenant key through the agentgateway config-resource API.
#   usage: issue-key.sh <alias> <models-csv> <ignored-budget> <ignored-duration>
#   e.g.   issue-key.sh acme "fast,smart" 50.00 30d
#
# The budget/duration args are accepted for call-site compatibility and
# ignored (with a note on stderr): agentgateway keys carry no USD budget
# in this deployment — the model allowlist pushed here IS the wall, and
# the portal's prompt meter narrows it. The admin API is unauthenticated
# on the compose network only, so the call runs inside the portal
# container (which can reach agentgateway:15000); nothing is published
# to the host for this.
set -euo pipefail

ALIAS="${1:?alias required}"
MODELS="${2:?models csv required, e.g. fast,smart,frontier}"
# $3 budget / $4 duration: accepted, ignored (see header).
[ -n "${3:-}" ] && echo "note: budget/duration args are ignored — the allowlist is the wall" >&2

KEY="zn-$(openssl rand -hex 32)"
HASH=$(printf %s "$KEY" | openssl dgst -sha256 | awk '{print $NF}')

MODEL_JSON=$(printf '%s' "$MODELS" \
  | awk -F, '{for(i=1;i<=NF;i++){printf "%s\"%s\"", (i>1?",":""), $i}}')

PAYLOAD="{\"resources\":[{\"value\":{\"keyHash\":\"sha256:${HASH}\",\"metadata\":{\"name\":\"${ALIAS}\",\"zaino_org_id\":\"${ALIAS}\",\"zaino_user_id\":\"${ALIAS}\",\"zaino_key_hash\":\"${HASH}\"},\"allowedModels\":[${MODEL_JSON}]}}]}"

docker compose exec -T portal wget -qO- \
  --header='Content-Type: application/json' \
  --post-data="$PAYLOAD" \
  http://agentgateway:15000/api/config/resources/llm.apiKey \
  | jq --arg key "$KEY" --argjson models "[${MODEL_JSON}]" \
      '{key: $key, token: .resources[0].id, models: $models}'

# The JSON above is the ONLY thing on stdout, so callers can pipe it
# straight into jq / json.load. Human guidance goes to stderr instead.
FIRST_MODEL=$(printf '%s' "$MODELS" | cut -d, -f1)
cat >&2 <<EOF

Test it before handing it out:
  curl -s https://${API_DOMAIN:-api.zaino-ai.com}/v1/chat/completions \\
    -H "Authorization: Bearer <KEY>" \\
    -H 'Content-Type: application/json' \\
    -d '{"model":"${FIRST_MODEL}","messages":[{"role":"user","content":"hi"}]}'
EOF
