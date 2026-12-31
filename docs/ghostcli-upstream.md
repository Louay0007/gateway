# Using GhostCLI as the Zaino gateway upstream

> Setup guide for pointing the gateway's data plane at
> `https://ghostcli.cloud/v1`. Companion to `docs/agentgateway-migration.md`.

## 0. Status

**LIVE.** The gateway runs on GhostCLI since the agentgateway migration.
The working credential lives only in `.env` on the VPS as `UPSTREAM_API_KEY`
(`gcli_…`), which the hedge service forwards to GhostCLI. Never paste a
key into a tracked document: this repo is public.

`GET /v1/models` lists `claude-opus-5-6`, `claude-sonnet-5-5`,
`claude-fable-5.2` and `gpt-6.3-astra` (context window 256,000, auto-compact
at 224,000). The key is IP-authorized: the VPS egress IP must be on the
GhostCLI allowlist, or every call 403s.

## 1. Tier mapping (GhostCLI → Zaino aliases)

| Zaino alias | GhostCLI model | Rationale |
|---|---|---|
| `fast` | `claude-sonnet-5-5` | lightest GhostCLI engine — matches the `fast` tier promise |
| `smart` | `claude-opus-5-6` | everyday coding — the default workhorse |
| `frontier` | `gpt-6.3-astra` | deepest reasoning — Pro and above |
| `fable` | `claude-fable-5.2` | long-horizon agents — Max and Enterprise |

**Invariant:** customers still see only `fast` / `smart` / `frontier` /
`fable`. The GhostCLI model names live only in
`config/agentgateway/config.yaml` and `prices/models.yaml` (and nowhere on
the customer surface). `prices/models.yaml` must stay in lockstep with
`config/agentgateway/catalog.json` — enforced by
`portal/tests/pricing-consistency.test.ts`.

## 2. Verify the upstream before touching config

```sh
# 2a. Model list (must succeed; no auth error)
curl -sS -m 20 https://ghostcli.cloud/v1/models \
  -H "Authorization: Bearer $GHOSTCLI_API_KEY" | jq '.data[].id'

# 2b. One call per tier model, one per wire format (must return 200)
for m in claude-sonnet-5-5 claude-opus-5-6 gpt-6.3-astra claude-fable-5.2; do
  echo "== $m =="
  curl -sS -o /dev/null -w "%{http_code}\n" -m 30 \
    https://ghostcli.cloud/v1/chat/completions \
    -H "Authorization: Bearer $GHOSTCLI_API_KEY" \
    -H "Content-Type: application/json" \
    -d "{\"model\":\"$m\",\"messages\":[{\"role\":\"user\",\"content\":\"ping\"}],\"max_tokens\":8}"
done
```

GhostCLI serves all four wire formats natively: `/v1/messages` (Anthropic),
`/v1/chat/completions`, `/v1/responses` (OpenAI Responses) and
`/v1beta/models/{model}:generateContent` (Gemini). The gateway exposes
the first three; the Gemini format is a direct GhostCLI call.

## 3. Switch the gateway

### 3a. `.env` (on the VPS, never committed)

```sh
UPSTREAM_BASE_URL=https://ghostcli.cloud/v1
UPSTREAM_API_KEY=gcli_...   # active key, IP-authorized to the VPS
```

`agentgateway` points at the hedge service (`http://hedge:8091/v1`), which
forwards to `UPSTREAM_BASE_URL` with `UPSTREAM_API_KEY`. The hedge strips
the `/v1` prefix before forwarding, so the base URL keeps its `/v1`.

### 3b. `config/agentgateway/config.yaml`

Each of the eight entries (four aliases + four `claude-*` twins) carries
`params.model` set to its GhostCLI model, with formats
`completions`, `messages` and `responses`. The CEL transformations
(reasoning floor, verbosity floor, PDF/image guard, max-token clamp) are
identical across entries — change one, change all eight.

### 3c. `prices/models.yaml` + `config/agentgateway/catalog.json`

Rates are per tier (fast 1/5, smart 3/15, frontier and fable 15/75
$/Mtok input/output), keyed by the GhostCLI model name. The `aliases:`
registry maps each model back to its tier. GhostCLI publishes no pricing
in `/v1/models`, so the rates are placeholders until a real invoice
arrives — replace them in both files, in one commit.

### 3d. Redeploy

```sh
git pull
docker compose up -d hedge agentgateway portal jobs
```

## 4. Probe the gateway

```sh
curl -sS https://api.zaino-ai.com/v1/models -H "Authorization: Bearer zn-..."
# → fast, smart, frontier, fable (plus claude-* twins)
```

## 5. Rollback

Revert `.env` (`UPSTREAM_BASE_URL`/`UPSTREAM_API_KEY`) and
`config/agentgateway/config.yaml` to the previous upstream, then
`docker compose up -d hedge agentgateway`. No migration is involved, so
rollback is a config revert + restart.

## 6. Notes

- GhostCLI's context window is 256,000 tokens (auto-compact at 224,000).
  `CONTEXT_WINDOW` in `portal/components/docs/docs-data.ts` and the
  catalog `limits.context` both carry 256,000.
- The gateway key (`zn-…`) and the GhostCLI key (`gcli_…`) are different
  credentials with different lifetimes. The GhostCLI key lives only in the
  VPS `.env` and must be backed up off-box.
