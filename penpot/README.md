# Penpot 2.20 self-host + GhostCLI bridge

Upstream Penpot 2.20 stack (Postgres 15, Valkey, backend, frontend, exporter,
admin console, MCP server, Mailpit) with local overrides and a bridge to the
GhostCLI OpenAI-compatible endpoint.

## Start / stop

```sh
./scripts/penpot-up.sh          # generate penpot/.env.penpot, start, print URLs
./scripts/penpot-up.sh --status
./scripts/penpot-up.sh --logs
./scripts/penpot-up.sh --down
```

| Service | URL |
|---|---|
| Penpot UI | http://localhost:9001 |
| Penpot MCP (Streamable HTTP) | http://localhost:4401/mcp |
| Penpot MCP plugin WebSocket | ws://localhost:4402 |
| MCP through frontend (with userToken) | http://localhost:9001/mcp/stream?userToken=<KEY> |
| Mailpit (invite/registration mail) | http://localhost:8026 |

Admin profile: `admin@zaino.local` (pick its password when you create it; change it).
Secrets live in `penpot/.env.penpot` (0600, gitignored): `PENPOT_SECRET_KEY`,
`PENPOT_PUBLIC_URI`.

## Files

- `penpot/docker-compose.yaml` — stock upstream compose, do not edit; bump
  `PENPOT_VERSION` in `penpot/.env.penpot` to upgrade.
- `docker-compose.zaino.yml` — local ports (`127.0.0.1` only), secret wiring,
  Mailpit persistence, MCP bind.
- `scripts/penpot-up.sh` — wraps `docker compose -p penpot -f ... -f ...`.
- `penpot/ai-bridge.mjs` — GhostCLI chat-completions (with tools) ↔ Penpot MCP.

## Connect GhostCLI to Penpot

Penpot has no built-in LLM field: its AI workflow is the MCP server, driven by
an MCP client that talks to a model endpoint. With MCP enabled (it is, see
`PENPOT_FLAGS`) the chain is:

```
GhostCLI  /v1/chat/completions   (claude-opus-5-6, tools + vision)
   ↕  penpot/ai-bridge.mjs
Penpot MCP server  :4401
   ↕  WebSocket
Penpot MCP plugin  (in your open Penpot tab — MCP → Connect)
```

### 1. MCP key

Open http://localhost:9001 and sign in as `admin@zaino.local`, then
**Your account → Integrations → MCP Server → enable → Generate MCP key**, or
pull the same token from the CLI:

```sh
PENPOT_EMAIL=admin@zaino.local PENPOT_PASSWORD="<your-password>" \
  ./scripts/penpot-mcp-token.sh --url
```

The key is `type=mcp` on the profile's access tokens; one per profile, valid
until expiry or revoke. It is already wired into this repo's `opencode.json`
(gitignored) as the remote MCP server `penpot`:

```
http://localhost:9001/mcp/stream?userToken=<KEY>
```

Verify: `opencode mcp list` shows `penpot  connected`; the tools appear in
this OpenCode session as `penpot_*` (`penpot_high_level_overview`,
`penpot_penpot_api_info`, `penpot_execute_code`, `penpot_export_shape`).
Keep a Penpot file open and click **MCP → Connect** in its toolbar — the
token authenticates the client, the connected tab supplies the file.

### 2. Run the bridge

Environment comes from the repo's `.env` (`UPSTREAM_BASE_URL`,
`UPSTREAM_API_KEY`) — override with `AIPILOT_BASE_URL`, `AIPILOT_API_KEY`,
`GHOSTCLI_MODEL` (default `claude-opus-5-6`).

```sh
export PENPOT_MCP_URL="http://localhost:4401/mcp?userToken=<KEY>"
node penpot/ai-bridge.mjs --list-tools
node penpot/ai-bridge.mjs "List the pages in the open file"
node penpot/ai-bridge.mjs "Create a 3-column card row using the existing color tokens"
```

In Penpot open a design file and click **MCP → Connect** in the toolbar first;
the bridge can only reach a file through a connected tab. If you see
`No userToken found in session context`, the `userToken` is missing from
`PENPOT_MCP_URL`.

You can also point `PENPOT_MCP_URL` at the gateway instead of GhostCLI directly
(use the `smart` or `frontier` alias, both tool-capable):

```sh
export AIPILOT_BASE_URL="https://api.zaino-ai.com/v1"
export AIPILOT_API_KEY="zn-..."
export AIPILOT_MODEL="frontier"
```

### 3. Or wire Penpot MCP into your MCP client

Same auth URL, no bridge needed:

```sh
# OpenCode / Claude Code / Codex style
claude mcp add --transport http penpot "http://localhost:9001/mcp/stream?userToken=<KEY>"
```

OpenCode `opencode.json`:

```json
{ "mcp": { "penpot": { "type": "remote", "url": "http://localhost:9001/mcp/stream?userToken=<KEY>", "enabled": true } } }
```

The client's own model (GhostCLI provider in `~/.config/opencode/opencode.json`)
then drives Penpot through the tools: `high_level_overview`,
`penpot_api_info`, `execute_code`, `export_shape`.

## Production notes

- `PENPOT_PUBLIC_URI` must be `https://<domain>`; set `PENPOT_SECRET_KEY` to
  the same value in backend, admin console, exporter (the override reads it
  from `penpot/.env.penpot`).
- Turn off `disable-email-verification` and `disable-secure-session-cookies`
  in `docker-compose.zaino.yml` (`x-flags`) once SMTP is real.
- OAuth MCP sign-in needs HTTPS and `PENPOT_MCP_AUTH_URI=https://<domain>/api/mcp/oauth`
  on `penpot-mcp` plus the `/.well-known/oauth-authorization-server/api/mcp/oauth`
  route; for localhost use the `userToken` URL.
- Upgrade: bump `PENPOT_VERSION` and re-pull; do not change `PENPOT_SECRET_KEY`.
