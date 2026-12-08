# auth-edge — the `zn-` → `sk-` prefix boundary in front of LiteLLM.
#
# Deliberately tiny and dependency-free: node:http only. A credential proxy
# is the last place to accept a supply-chain dependency, and a small image is
# one fewer thing to audit on every upgrade.
FROM node:22-alpine

WORKDIR /app
# An explicit list, not `COPY *.mjs` — the tests (`*.test.mjs`) must not ship.
# ADDING A MODULE MEANS ADDING IT HERE: a missing import fails at container
# start, not at build, so the deploy would go green past the build step and
# then die on the first request.
COPY identity.mjs upstream-guard.mjs responses-shim.mjs \
     max-tokens.mjs empty-answer.mjs user-messages.mjs server.mjs ./

USER node

# Loopback only. The edge is reachable exclusively from Caddy on the same
# host; it must never be published on a routable interface.
ENV AUTH_EDGE_HOST=127.0.0.1 \
    AUTH_EDGE_PORT=4001 \
    AUTH_EDGE_UPSTREAM=http://127.0.0.1:4000

# The Responses→Chat shim is imported by server.mjs and runs in-process at
# the edge — it is not a separate service, deliberately. It must sit
# BEFORE LiteLLM so metering stays on /v1/chat/completions.
EXPOSE 4001

CMD ["node", "server.mjs"]