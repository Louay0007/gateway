#!/usr/bin/env bash
# Mint a scoped tenant key through the agentgateway config-resource API.
#   usage: issue-key.sh <alias> <models-csv> <ignored-budget> <ignored-duration>
#   e.g.   issue-key.sh acme "fast,smart" 50.00 30d
#
# The budget/duration args are accepted for call-site compatibility and
# ignored (with a note on stderr): agentgateway keys carry no USD budget
# in this deployment — the model allowlist pushed here IS the wall, and
# the portal's prompt meter narrows it. The admin API is unauthenticated
# on the compose network only, so the mint runs inside the jobs
# container (which can reach agentgateway:15000 and already carries the
# portal's client code); nothing is published to the host for this.
# (Busybox wget in the portal image only speaks GET/POST — the resource
# API needs PUT, hence node.)
set -euo pipefail

ALIAS="${1:?alias required}"
MODELS="${2:?models csv required, e.g. fast,smart,frontier}"
[ -n "${3:-}" ] && echo "note: budget/duration args are ignored — the allowlist is the wall" >&2

docker compose exec -T -e ALIAS="$ALIAS" -e MODELS_CSV="$MODELS" jobs \
  node --experimental-transform-types \
  --import ./scripts/register-ts-resolve.mjs \
  --input-type=module <<'EOF'
import { generateKey } from "@/lib/agentgateway/client";
import { createHash } from "node:crypto";
const key = "zn-" + createHash("sha256").update(crypto.randomUUID()).digest("hex");
const models = (process.env.MODELS_CSV ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const issued = await generateKey({
  key,
  keyAlias: process.env.ALIAS,
  organizationId: process.env.ALIAS,
  userId: process.env.ALIAS,
  models,
});
console.log(JSON.stringify({ key: issued.key, token: issued.token, models: issued.models }));
EOF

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
