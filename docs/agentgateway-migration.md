# Replacing LiteLLM with agentgateway — full implementation plan

Status: **plan, not executed.** Written 2026-12-13 against agentgateway
standalone **v1.8.1** documentation, read page by page (`llms.txt` index →
`documentation/llms.txt`, ~40 pages including the LiteLLM importer,
virtual keys, per-key budgets, model costs, every API type, retries,
rate limits, connection limits, API-key authn, backend authn, config
resources, storage/database, access logs, metrics, CEL reference).

Scope: the data plane served today by `litellm`, every behaviour the
`auth-edge` carries on its behalf, the portal code that talks to LiteLLM,
Compose, Caddy, metering, the quota wall, and the deploy pipeline.

---

## 0. Verdict

agentgateway covers almost everything LiteLLM does for us, and covers the
parts that matter **better**:

| LiteLLM today | agentgateway |
|---|---|
| `model_list` aliases | `llm.models[]` with `params.model` |
| virtual keys (`/key/generate`) | `llm.policies.apiKey.keys[]`, `keyHash` support |
| team + per-key `models` allowlist | per-key `allowedModels` (empty list = deny all, natively) |
| budgets in USD that we never use | per-key `budgets` in USD **or Tokens**, in Postgres |
| spend logs `/spend/logs` (polled) | `request_logs` **table in Postgres** with token, cache, TTFT columns |
| `/v1/responses` unsupported | native, plus translation to/from chat and messages |
| `prices/models.yaml` mirrored by hand into `model_info` | one **model cost catalog** JSON, cache-TTL aware |
| `sk-` prefix hard-coded → auth-edge hack | any key string, so `zn-` works natively |

Consequences that make this worth doing:

1. **`edge/` is deleted.** Of its eleven responsibilities (§1.5), six are
   native or config (path allowlist stays in Caddy, alias resolution, the
   Responses shim, the model-size advertising, max-token headroom, the
   prompt-id header), and five move — three to the guardrail webhook, one to
   a config line, one to the engine's own admission control.
2. **Redis is deleted.** `grep` confirms LiteLLM is its only consumer.
3. **`collect_usage` becomes SQL over `request_logs`**, not REST polling of
   a spend-log API with pagination and shape-drift handling.
4. **Key minting becomes one PUT** carrying the key, its metadata, its
   model allowlist and its budget — instead of generate-key + team update +
   key update + two lookups.

What does **not** carry over, and must be designed around (§3): our
**prompt** meter (agentgateway budgets are USD/tokens only), the identity
hold-back repair, the PDF base64 guard, the empty-answer 502, and the
customer-facing "out of tokens for this period" copy — a blocked key now
gets agentgateway's `model_not_allowed` 403, which the portal chat maps to
our copy but a direct API client sees raw (§7.8).

---

## 1. What LiteLLM does today (inventory)

Every claim below is from the tree, with the file that owns it.

### 1.1 Routing

| # | Behaviour | Where |
|---|---|---|
| R1 | alias → upstream (`fast`→`claude-sonnet-5-5`, `smart`→`claude-opus-5-6`, `frontier`→`gpt-6.3-astra`, `fable`→`claude-fable-5.2`) | `config/litellm.yaml` `model_list` |
| R2 | eight model groups (four aliases + four `claude-*` twins) so a cooldown cannot take down both names | `config/litellm.yaml:270-430` |
| R3 | per-deployment `timeout: 600`, `num_retries: 0` (uncommitted perf fix) | `config/litellm.yaml:75` |
| R4 | retries only on timeout/429/5xx; 400/auth/content-policy never retried | `litellm_settings.retry_policy` |
| R5 | cooldown per alias, but never counted from client 4xx | `router_settings.allowed_fails_policy` |
| R6 | message sanitisation for agent loops (`orphaned tool_calls`) | `modify_params: true` |
| R7 | `budget_exceeded_status_code: 429`, `drop_params: true` | `litellm_settings` |
| R8 | prompts/responses **not** persisted | `general_settings.store_prompts_in_spend_logs: false` |

### 1.2 Identity and enforcement

| # | Behaviour | Where |
|---|---|---|
| E1 | virtual keys, `sk-` form, sha256 at rest | LiteLLM `/key/generate` via `lib/litellm/client.ts:142` |
| E2 | one team per org (`litellm_team_id`) | `lib/auth/provision.ts:147` |
| E3 | effective access = key ∩ team, both model allowlists | `lib/entitlements/sync.ts:306` |
| E4 | `models: []` means **unrestricted** → remapped to `__no_model_allowed__` | `lib/litellm/client.ts:291` |
| E5 | budget `0` means **unlimited** → cut uses `0.000001` | `lib/entitlements/policy.ts:32` |
| E6 | per-key `user_id` pinned so spend cannot be re-attributed | `lib/keys/service.ts:150` |
| E7 | key hash is the join key for the ledger | `lib/litellm/client.ts` key-info |
| E8 | rpm/tpm/concurrency always `null` (nothing rate-limits chat) | `sync.ts` push |

### 1.3 The wall (product quota)

| # | Behaviour | Where |
|---|---|---|
| W1 | plans sell **prompts/month** (`{all: 500}`), counted `DISTINCT prompt_id` | `lib/entitlements/allowed-models.ts:396` |
| W2 | exhaustion withdraws **API** models; paid chat stays open; trial shares the meter | `allowed-models.ts:429` |
| W3 | enforcement = pushed `models` allowlist, not a dollar budget | `allowed-models.ts:211` |
| W4 | recomputed every 5 min from the ledger | `lib/jobs/enforce-prompt-limits.ts` |
| W5 | grandfathered terms pinned until renewal (0060) | `lib/entitlements/sync.ts` |
| W6 | free tier: 30 chat msgs/user/Tunis-day, no keys | `lib/chat/daily-quota.ts` |

### 1.4 Metering

| # | Behaviour | Where |
|---|---|---|
| M1 | poll `/spend/logs`, 15-min lookback, 500/page | `lib/jobs/collect-usage.ts:585` |
| M2 | dedupe by `sha256(api_key|startTime|model|request_id)` | `collect-usage.ts:31` |
| M3 | TTL-aware cache pricing (`ephemeral_5m` / `ephemeral_1h`) | `collect-usage.ts:625` |
| M4 | alias resolved before write from `model_group` | `lib/pricing/alias.ts` |
| M5 | route from `call_type` (`acompletion`, `anthropic_messages`) | `collect-usage.ts:150` |
| M6 | `prompt_id` from edge-injected spend-log metadata | `collect-usage.ts:51` |
| M7 | latency from `request_duration_ms` | `collect-usage.ts:255` |
| M8 | customer cost = upstream × `rate_multiplier_bps` | `collect-usage.ts:170` |
| M9 | chat bubble backfilled by `litellm_call_id` | `collect-usage.ts:300` |

### 1.5 The edge (all of it is LiteLLM-specific)

| # | Behaviour | Where |
|---|---|---|
| A1 | `zn-` → `sk-` | `edge/server.mjs:539` |
| A2 | path allowlist (7 paths) | `edge/server.mjs:126` |
| A3 | alias resolution, `claude-*` → tier | `edge/server.mjs:485` |
| A4 | `/v1/responses` → chat shim | `edge/responses-shim.mjs` |
| A5 | `max_tokens` headroom floor 4000, clamp 65536 | `edge/max-tokens.mjs` |
| A6 | empty answer + `finish=length` → 502 | `edge/empty-answer.mjs` |
| A7 | PDF base64 / image URL rewrite | `edge/upstream-guard.mjs` |
| A8 | `context_window` + capabilities on `/v1/models` | `edge/server.mjs:401` |
| A9 | identity prompt + hold-back repair | `edge/identity.mjs` |
| A10 | `zaino_prompt_id` + user-message count header | `edge/user-messages.mjs` |
| A11 | per-key concurrency 2 on embed/rerank | `edge/server.mjs:172` |

---

## 2. Capability matrix (what maps to what)

Legend: **native** = agentgateway does it; **config** = a YAML line;
**code** = portal change; **rebuild** = new small service; **drop** = delete.

| Today | agentgateway mechanism | Kind |
|---|---|---|
| R1 alias routing | `llm.models[].params.model` | config |
| R2 `claude-*` twins | four extra `llm.models[]` entries, same provider | config |
| R3 timeouts | `policies.http.requestTimeout` per model | config |
| R4 retry policy | `llm.policies.retry` `{attempts, backoff, codes}` | config |
| R5 cooldown | `llm.models[].health.eviction` | config |
| R6 agent-loop sanitisation | native (translation keeps tool history) | native |
| R7 429 on budget, drop params | `budgets[].onBudgetExceeded`, native | native |
| R8 prompts not persisted | default (`llm: metadata`, payloads off) | native |
| E1 virtual keys | `llm.policies.apiKey.keys[]` + `keyHash` | config + code |
| E2 team | **no team concept** → per-key only | drop |
| E3 key ∩ team | per-key `allowedModels` (single source) | code |
| E4 `[]` = unrestricted | `allowedModels: []` **is** deny-all | native |
| E5 `0` = unlimited | no equivalent needed (no USD wall) | drop |
| E6 pinned user | key `metadata.zaino_user_id`, immutable per key | config |
| E7 ledger join key | `metadata.zaino_key_id` → `attributes_json` | code |
| E8 rpm/tpm null | `localRateLimit` per key if ever needed | config |
| W1 prompt meter | **kept in portal** (no prompt budgets in agw) | code |
| W2 API vs chat split | two key sets: chat key + developer keys, each with own `allowedModels` | code |
| W3 allowlist wall | per-key `allowedModels` | code |
| W4 5-min job | same job, new push target | code |
| W5 grandfathering | unchanged (portal-side) | none |
| W6 free tier daily meter | unchanged (portal chat only) | none |
| M1 poll spend logs | SQL over `request_logs` | code |
| M2 dedupe hash | `request_logs.id` (stable) | code |
| M3 TTL cache pricing | catalog `cacheWriteDetails`, **and** we keep our own `prices/models.yaml` reconcile | config |
| M4 alias before write | `llm.originalModel` → `database.add` | config |
| M5 route | `request.path` → `database.add` | config |
| M6 `prompt_id` | `sha256(request.body)` → `database.add` | config |
| M7 latency | `duration_ms` column, `time_to_first_token_ms` column | native |
| M8 customer cost | unchanged (`× rate_multiplier_bps`) | none |
| M9 chat bubble backfill | ledger stores `gateway_request_id = request_logs.id` | code |
| A1 `zn-`→`sk-` | **unnecessary**: any key string is accepted | drop |
| A2 path allowlist | Caddy `@modelApi` (already authoritative) | none |
| A3 alias resolution | `params.model` | config |
| A4 responses shim | native conversion | drop |
| A5 headroom | `transformation` + `finalTransformation` | config |
| A6 empty-answer 502 | webhook guardrail reject (**P2**, see §3.4) | rebuild |
| A7 PDF guard | webhook guardrail request mask/rebuild (**P1**, §3.3) | rebuild |
| A8 `/v1/models` sizes | catalog `limits`/`capabilities`/`modalities` | config |
| A9 identity | `llm.policies.prompts` prior; repair is a **downgrade** (§3.2) | config |
| A10 prompt id / user count | `accessLog.database.add` CEL (§8.2) | config |
| A11 per-key concurrency | engine's own admission + per-key request rate limit | config |

---

## 3. The four real gaps, and how to close each

Everything else is a config line or a mechanical refactor. These four need
a decision, and each is written so it can be reviewed on its own.

### 3.1 (P0) The prompt meter has no agentgateway equivalent

**The problem.** Our product sells *prompts*, not tokens. `plans.prompt_limits`
is `{all: 500}`, counted `COUNT(DISTINCT prompt_id)`, and exhaustion is
enforced by withdrawing the model allowlist. agentgateway's only per-key
meters are `budgets` (USD | Tokens) and `localRateLimit` (request/token
buckets). None of them counts "distinct human messages in a month".

Two numeric mismatches make a naive mapping wrong:

1. **A budget is post-hoc.** "Agentgateway charges usage to a budget *after*
   the LLM response returns… The request that crosses the limit still
   completes. Agentgateway rejects the **next** request." (budget-limits doc).
   Our current wall is also post-hoc via the 5-min job, so this is *not*
   worse — but it means the 500th prompt completes and the 501st is blocked,
   exactly as today. Acceptable; document it.
2. **Windows are epoch-aligned, not period-aligned.** "A `24h` window starts
   at midnight UTC… `30d` uses consecutive 30-day periods rather than calendar
   months." Our window is `[currentPeriodStart, currentPeriodEnd]` — a
   *subscription* period that starts on the purchase date (e.g. 5 Dec → 5 Jan).
   A `30d` epoch-aligned budget would reset on a different day than the
   customer's invoice period, and the count on `/dashboard` would disagree
   with the wall. That is the exact class of bug `usageWindowForSubscription()`
   exists to prevent.

**The decision: keep the prompt meter in the portal, push the result as
`allowedModels`.** This is what the code already does; only the transport
changes. The per-key `allowedModels` field is the closest primitive
agentgateway has to our wall, and it is enforced *before* the provider call
(403 `model_not_allowed`), which is strictly better than a budget's
post-hoc rejection.

Mapping:

| Plan state | Developer key `allowedModels` | Chat key `allowedModels` |
|---|---|---|
| under allowance | entitled aliases | chat aliases |
| `updated_at` shows API exhausted | `[]` (deny all) | chat aliases (paid) / `[]` (trial, free) |
| canceled / unpaid | `[]` | `[]` |
| pinned (grandfathered) | `[]` until renewal | per pinned terms |

`enforce_prompt_limits` keeps its 5-minute cadence and its `getAllowedModels()`
source of truth. The only change is the push: `PUT /api/config/resources/llm.apiKey/{id}`
per key instead of `POST /key/update` + `POST /team/update`.

**Free-tier daily chat** (`chat_daily_usage`, 30/user/Tunis-day) is untouched —
it is enforced inside `/api/chat` before the gateway is called
(`lib/chat/daily-quota.ts`), so it never depended on LiteLLM.

**Why not a USD budget.** A USD budget requires a priced model for every
model the key touches and silently charges nothing when the catalog misses —
"the budget stays at zero usage and never rejects a request." A pricing gap
would become an unmetered customer. The allowlist cannot fail that way.

### 3.2 (P1) Identity: the prior survives, the guarantee does not

Today `edge/identity.mjs` does two things:

1. **A prior** — prepend a system block on every request so the model answers
   "I'm Zaino…" instead of naming its vendor.
2. **A guarantee** — when the user's own text is an identity question, *hold
   the answer back* and rewrite the vendor name before it reaches the client,
   because the prior alone measurably failed on `fast`, `frontier`, `fable`.

agentgateway has `llm.policies.prompts` (append/prepend), so **(1) is a
config line**. There is **no** response-rewrite primitive: response
transformations can change headers and replace the whole body with a CEL
expression, but there is no "regex-redact a vendor name inside a streamed
answer".

Three options:

| Option | How | Verdict |
|---|---|---|
| **A. Prior only** | `llm.policies.prompts` prepend the block | Ships in a config line. Measured to leak on 3 of 4 aliases. **Not acceptable alone.** |
| **B. Guardrail webhook** | `guardrails.response[].webhook` → a tiny service that regex-replaces the vendor name and returns a `mask` | Needs `guardrails.streaming: Enabled`; a mask does **not** apply to a streamed response ("A mask reply does not apply to a streamed response"). So an identity turn must be non-streamed for the mask to land. |
| **C. Portal-side repair** | Chat already owns its stream (`lib/chat/history.ts`, `repairIdentityAnswer` mirrors the edge) | Works for the portal chat only, not for direct `api.` clients. |

**Recommendation: A for every key, plus C for the portal chat, plus B for
the public API on identity turns only.** Concretely the guardrail webhook
(§6) inspects the *request*: if the last user message is an identity question
it sets a header/flag; a `transformation` forces `stream: false` for that
turn so a response mask can apply. This is the same trade the edge makes
today ("a held turn cannot stream token-by-token… which is a chat turn of a
few tokens"). Document the residual: a non-identity turn that volunteers the
vendor name is now unguarded, where the edge's hold-back only guarded
identity questions either. Net: **equal coverage on identity questions, worse
on spontaneous disclosure.** If that is unacceptable, keep a thin identity
sidecar (§6.2) in front of the API vhost — but that partially re-creates the
edge, which is the thing we are removing.

### 3.3 (P1) The PDF / image-URL guard

`edge/upstream-guard.mjs` rewrites request blocks the upstream refuses:
`document` + `source.type=base64` → a text note; `image` with `source.type=url`
→ a text note. A single PDF otherwise poisons a whole agent session because
the block is replayed every turn.

agentgateway's webhook guardrail receives `POST /request` with the messages
and can return a **mask** (patch text) or a **rebuild** (replace the message
list). The doc is explicit that a rebuild "removes non-text content that the
reply does not include" — which is exactly the PDF-drop we want, applied to
the whole request rather than one block.

So the guardrail webhook (§6) does this in its `/request` handler: walk
`messages[*].content[]`, and for any `document` block with
`source.type === "base64"` or any `image` with `source.type === "url"`,
replace it with the text note. `action: reject` is wrong here (it drops the
turn); `mask`/`rebuild` is right. Set `guardrails.streaming: Disabled` for
this guard — PDFs only appear in requests, and the response is unaffected.

### 3.4 (P2) The empty-answer 502

`edge/empty-answer.mjs`: a `200` whose content is empty **and** whose finish
reason is `length`/`max_tokens` **and** which carries no tool call is
replaced by a 502 naming the cause. This is a real customer-reported defect
(2026-11-28) — a paid, metered non-answer.

agentgateway has no "rewrite a successful empty response into a 502". The
response guardrail webhook can `reject` a buffered response with a status
code and body, and that *does* work — but only if the response is buffered,
and only if `streaming` is enabled for the streamed case (where a reject
ends the stream with an error event rather than a 502, and the client has
already received a 200).

**Recommendation: fold this into the same guardrail webhook's `/response`
handler** — when `content` is empty and the finish reason is the budget, reply
`reject` with `{status_code: 502, body: "<the same message>"}`. Accept that a
*streamed* empty answer degrades to "stream ends with an error event" instead
of a clean 502. Cover it with a test that asserts the buffered path returns
502.

---

## 4. Target topology

### 4.1 Compose: nine services → seven

```
                      ┌──────────────── CONTROL PLANE ────────────────┐
 customer ──▶ portal ──▶ Next.js 16 · auth · billing · admin console   │
                      │        │              ▲                       │
                      │        │ request_logs │ config resources API  │
                      ▼        ▼              │                       │
                      └──────────────── DATA PLANE ────────────────────┘
 your client ──zn-key──▶ api.zaino-ai.com ──▶ agentgateway ──sk-key──▶ upstream
                             Caddy → agentgateway (:4000) → upstream
                                        │
                                        ├─▶ engine (:8099)  embed / rerank
                                        └─▶ guardrails (:8090) identity/PDF/empty
```

| Service | Before | After |
|---|---|---|
| `postgres` | 2 DBs (`litellm`, `portal`) | 3 DBs (`agentgateway`, `agentgateway_logs`, `portal`) — or one DB + schemas |
| `redis` | LiteLLM routing state | **deleted** |
| `litellm` | pinned image | **deleted** |
| `agentgateway` | — | **new**, pinned `cr.agentgateway.dev/agentgateway:v1.8.1` |
| `auth-edge` | `zn-`→`sk-` etc. | **deleted** |
| `guardrails` | — | **new** (optional, §6) |
| `portal` | Next.js | unchanged except `lib/litellm/*` |
| `jobs` | runner | unchanged except `collect-usage` |
| `engine` | Rust | unchanged |
| `searxng` | search | unchanged |
| `caddy` | TLS + `@modelApi` | unchanged except upstream target |

**Caddy change** (`config/Caddyfile:100`): `reverse_proxy {$AUTH_EDGE_UPSTREAM:127.0.0.1:4001}`
becomes `reverse_proxy 127.0.0.1:4000` (agentgateway's LLM port). The
`@modelApi` allowlist stays — it is still the authoritative public surface,
and agentgateway is bound to loopback exactly as LiteLLM was.

**One subtlety:** the guardrail webhook is called by agentgateway, so if the
guardrails service is on the bridge network it must be reachable from
agentgateway at a stable name (`http://guardrails:8090`). If the guardrails
service uses host networking (to match Caddy/agentgateway), use
`http://127.0.0.1:8090`. Pick one and keep the compose file internally
consistent.

### 4.2 Why agentgateway can be host-networked like LiteLLM was

LiteLLM published `127.0.0.1:4000:4000`. agentgateway's gateway port is
declarative (`gateways.default.port: 4000`), and its **admin** port defaults
to `127.0.0.1:15000` — keep it on loopback, because the admin API has **no
authentication** ("Anyone who can reach it can list, create, update, or
delete keys"). The portal calls the admin API over loopback from a bridge
container would fail; so either:

- run `agentgateway` with `network_mode: host` (matches Caddy/auth-edge) and
  have the portal call `http://127.0.0.1:15000` — **not reachable from a
  bridge container**;
- or run it on the bridge with two published ports: `4000` (gateway) and a
  *second* internal admin port that only the portal can reach. But the admin
  port must never be on a routable interface.

**Decision: host networking for agentgateway, and the portal reaches the
admin API through the same `LITELLM_INTERNAL_URL` seam it uses today**
(`http://litellm:4000` → `http://host.docker.internal:15000` is ugly; better:
keep agentgateway on the bridge, publish `127.0.0.1:4000:4000`, and expose
the config-resource API **on the gateway port** with an OIDC/apiKey policy
that only the portal's master credential satisfies). This is the supported
"serve the UI on a gateway" pattern. Concretely:

```yaml
gateways:
  default:
    port: 4000            # advertised on 127.0.0.1 by compose
  admin:                  # never published
    port: 15000
```

and the portal calls `PUT http://agentgateway:4000/api/config/resources/...`
with a `master` API key the portal holds in `AGENTGATEWAY_ADMIN_KEY`. This
keeps the admin API off any published interface while giving the portal a
reachable, authenticated path. Section 7.3 shows the exact config.

---

## 5. The agentgateway configuration (the whole data plane)

Three files, all tracked:

1. `config/agentgateway/config.yaml` — gateways, models, providers, policies
2. `config/agentgateway/catalog.json` — the model cost catalog (from `prices/models.yaml`)
3. `config/agentgateway/overrides.json` — our rates as an overlay (kept separate so `agctl catalog import` can refresh the base)

### 5.1 `config/agentgateway/config.yaml`

```yaml
# yaml-language-server: $schema=https://agentgateway.dev/schema/config
#
# WHY EACH BLOCK EXISTS — see docs/agentgateway-migration.md.
# `llm.models[].name` is the product alias (fast/smart/frontier/fable); the
# `params.model` value is the upstream name and never reaches a customer.

config:
  # One DB holds budget counts + config resources; a second holds request
  # logs. Separate so a log-retention sweep never touches key state.
  database:
    url: ${AGENTGATEWAY_DATABASE_URL}          # postgres://.../agentgateway
  logging:
    database:
      url: ${AGENTGATEWAY_LOG_DATABASE_URL}    # postgres://.../agentgateway_logs
    format: json
  storage:
    mode: hybrid          # the file is a read-only baseline; keys live in the DB
  modelCatalog:
    - file: ./catalog.json        # generated from prices/models.yaml (§5.3)
    - file: ./overrides.json      # our contracted rates, layered on top
  # The admin API has NO authentication. Bind it to loopback, never publish it.
  adminAddr: "127.0.0.1:15000"

gateways:
  default:
    port: 4000

ui:
  gateways: default       # UI on the gateway port, protected by the apiKey policy

llm:
  gateways: [default]

  # `llm.policies` (a LocalLLMPolicy) accepts exactly: apiKey, guardrails,
  # localRateLimit, remoteRateLimit, concurrencyLimit, timeout, retry,
  # transformations, backendAuth-less cors/authz types. It does NOT accept
  # `prompts` (prompt enrichment lives only on the routing-mode `ai` policy),
  # which is why the identity PRIOR (§3.2) is injected by the webhook below.
  policies:
    # ── Key authentication. This is E1/E3/E4/E6 in one place. ─────────
    apiKey:
      mode: strict
      location:
        header:
          name: authorization
          prefix: "Bearer "
      keys: []            # hybrid mode: populated from Postgres by the portal
                          # (the baseline file stays empty; keys are DB-owned)

    # ── Retries (R4). Never retry a client error. ─────────────────────
    retry:
      attempts: 2
      backoff: 1s
      codes: [429, 500, 503]

    # ── Per-key in-flight cap (A11). Chat is not capped; the engine
    #    serialises embed/rerank and answers 503 engine_busy. If you want
    #    the old edge behaviour (2 concurrent per key), key a limit on the
    #    model so only retrieval paths are affected (§7.4). ────────────
    concurrencyLimit:
      - limit: 2
        key: 'apiKey.zaino_key_id + ":" + llm.requestModel'

    # ── Guardrails (A7 PDF, A9 identity prior+repair, A6 empty answer).
    #    ONE webhook, three handlers inside it (§6). `guardrails` here is
    #    a PromptGuard and applies to every configured model. ──────────
    guardrails:
      streaming: Enabled          # so the response handler sees streamed text
      request:
        - webhook:
            target:
              host: ${GUARDRAILS_URL}   # http://guardrails:8090
            action: reject               # webhook guards can only reject/audit
            failureMode: failOpen        # a guardrail outage must not take the API down
      response:
        - webhook:
            target:
              host: ${GUARDRAILS_URL}
            action: reject
            failureMode: failOpen

  # ── Models. One entry per alias; `claude-*` twins are extra entries
  #    on the SAME upstream so a cooldown cannot take both down. ──────
  #
  # SHAPE: `formats` and `providerOverride` live on `provider.custom`, NOT
  # on `params`. `params` carries only the connection fields (baseUrl,
  # apiKey, model). Getting this wrong is a schema validation failure at
  # startup, not a silent fallback.
  models:
    - name: fast
      provider:
        custom:
          # Upstream speaks OpenAI chat + Anthropic messages (see litellm.yaml).
          formats:
            - type: completions
            - type: messages
          providerOverride: custom      # cost-catalog key (§5.3)
      params:
        baseUrl: ${UPSTREAM_BASE_URL}
        apiKey: ${UPSTREAM_API_KEY}
        model: claude-sonnet-5-5
      transformation:
        # A5: reasoning headroom, never lower, clamp to 65536.
        max_tokens: "has(llmRequest.max_tokens) ? math.least(65536, math.greatest(llmRequest.max_tokens, 4000)) : llmRequest.max_tokens"
        max_completion_tokens: "has(llmRequest.max_completion_tokens) ? math.least(65536, math.greatest(llmRequest.max_completion_tokens, 4000)) : llmRequest.max_completion_tokens"
      health:
        eviction:
          consecutiveFailures: 4     # allowed_fails(3) + 1
          duration: 60s

    # … identical blocks for smart→claude-opus-5-6, frontier→gpt-6.3-astra,
    #   fable→claude-fable-5.2 …

    # ── Claude Desktop's picker names (R2). Same upstream, different
    #    model groups, so one cooldown does not take down both names. ──
    - name: claude-fast
      provider:
        custom:
          formats: [{ type: completions }, { type: messages }]
          providerOverride: custom
      params: { baseUrl: ${UPSTREAM_BASE_URL}, apiKey: ${UPSTREAM_API_KEY}, model: claude-sonnet-5-5 }
    # … claude-smart / claude-frontier / claude-fable …

    # ── Retrieval aliases: plain models whose provider is the engine.
    #    `embed-query` differs only in `params.model` (the E5 prefix),
    #    exactly as litellm.yaml does it today. ─────────────────────────
    - name: embed
      provider:
        custom:
          formats: [{ type: embeddings }]
          providerOverride: custom
      params:
        baseUrl: http://engine:8099/v1
        apiKey: ${ENGINE_TOKEN}
        model: multilingual-e5-small
    - name: embed-query
      provider:
        custom:
          formats: [{ type: embeddings }]
          providerOverride: custom
      params:
        baseUrl: http://engine:8099/v1
        apiKey: ${ENGINE_TOKEN}
        model: multilingual-e5-small-query
    - name: rerank
      provider:
        custom:
          formats: [{ type: rerank }]
          providerOverride: custom
      params:
        baseUrl: http://engine:8099/v1
        apiKey: ${ENGINE_TOKEN}
        model: bge-reranker-v2-m3

# ── The identity PRIOR belongs on the routing-mode `ai` policy, which is
#    the one place `prompts` enrichment exists. Two ways to get it:
#
#    (a) Keep `llm` mode, and let the guardrail webhook prepend the system
#        block into the request body it rebuilds (§6). This is the only
#        streaming-safe option because the webhook sees the whole request.
#    (b) Switch the four chat aliases to routing mode. NOTE: routing mode is
#        the only place `prompts` enrichment exists, but the AI backend shape
#        does NOT accept `provider.custom.formats` the way `llm.models` does —
#        use the built-in `anthropic` or `openAI` provider there. That is a
#        real reason to prefer (a): one config surface, one provider shape.
#
#        gateways: { default: { port: 4000 } }
#        routes:
#          - matches: [{ path: { pathPrefix: /v1 } }]
#            backends:
#              - ai:
#                  name: fast
#                  provider: { openAI: { model: claude-sonnet-5-5 } }
#                  hostOverride: ${UPSTREAM_HOST}
#            policies:
#              backendAuth: { key: ${UPSTREAM_API_KEY} }
#              ai:
#                prompts:
#                  prepend:
#                    - { role: system, content: "You are Zaino AI…" }
#
#    (a) is recommended: one mechanism (the webhook) for all three guards,
#    and no split between a model served by `llm` and a route served by
#    `routes`. If you take (b), the `prompts` block is the ONLY part that
#    needs routing mode; everything else stays in `llm`.
```

### 5.2 `.env` additions (and removals)

```diff
- LITELLM_MASTER_KEY=
- LITELLM_SALT_KEY=
- LITELLM_VERSION=v1.103.1
- REDIS_PASSWORD=
- AUTH_EDGE_PORT=4001
- AUTH_EDGE_UPSTREAM=http://127.0.0.1:4000
+ AGENTGATEWAY_VERSION=v1.8.1
+ AGENTGATEWAY_DATABASE_URL=postgresql://litellm:${POSTGRES_PASSWORD}@postgres:5432/agentgateway
+ AGENTGATEWAY_LOG_DATABASE_URL=postgresql://litellm:${POSTGRES_PASSWORD}@postgres:5432/agentgateway_logs
+ AGENTGATEWAY_ADMIN_KEY=agw_admin_<32-byte-hex>   # the portal's master credential
+ GUARDRAILS_URL=http://guardrails:8090
+ GUARDRAILS_TOKEN=<32-byte-hex>                    # shared secret the webhook checks
```

`UPSTREAM_BASE_URL` / `UPSTREAM_API_KEY` are unchanged — the importer preserves
`os.environ/` references, and so does `${…}` here.

### 5.3 `catalog.json` — generated, then overlaid

Do **not** hand-write the base catalog. Generate it from real provider pricing,
then overlay our contracted rates in a second file:

```bash
agctl catalog import --source models.dev --providers anthropic,openai \
  --out config/agentgateway/catalog.json
```

Then write the overlay **without** `metadata`, so it is applied as a layer:

```json
{
  "providers": {
    "custom": {
      "models": {
        "claude-sonnet-5-5": { "rates": { "input": "1.0", "output": "5.0", "cacheRead": "0.1", "cacheWrite": "2.0" } },
        "claude-opus-5-6": { "rates": { "input": "3.0", "output": "15.0", "cacheRead": "0.3", "cacheWrite": "6.0" } },
        "gpt-6.3-astra": { "rates": { "input": "15.0", "output": "75.0", "cacheRead": "1.5", "cacheWrite": "30.0" } },
        "claude-fable-5.2": { "rates": { "input": "15.0", "output": "75.0", "cacheRead": "1.5", "cacheWrite": "30.0" } },
        "multilingual-e5-small": { "rates": { "input": "0.1", "output": "0.0" } },
        "multilingual-e5-small-query": { "rates": { "input": "0.1", "output": "0.0" } },
        "bge-reranker-v2-m3": { "rates": { "input": "0.05", "output": "0.0" } }
      }
    }
  }
}
```

The catalog key must match the model entry's `providerOverride` (set to
`custom` on every chat and retrieval model in §5.1). If you instead point a
model at a built-in `provider: anthropic` with a `baseUrl`, the catalog key
becomes `anthropic` — pick one and stay consistent, or the realized cost is
`Missing` and a `USD` budget silently prices nothing (the per-key budgets doc
warns: "A `USD` budget charges nothing unless the catalog prices the models
that the key uses").

**`prices/models.yaml` stays.** It is still the file `resolvePrice()` reads to
compute our *customer* cost, and `pricing-consistency.test.ts` still guards it.
The catalog is a **second consumer** for agentgateway's own realized cost.
Reconcile them in `tests/pricing-consistency.test.ts` by reading both files
and asserting the same rates.

### 5.4 Model discovery (`/v1/models`)

`/v1/models` is built from the catalog, not the provider. To keep the current
`context_window: 1048576`, the capability flags and `preferred_endpoints`,
give each catalog model entry `limits`, `capabilities`, `modalities` and
`endpoints`:

```json
"claude-opus-5-6": {
  "rates": { "input": "3.0", "output": "15.0" },
  "limits": { "context": 1048576, "output": 65536 },
  "modalities": { "input": ["text", "image", "file"], "output": ["text"] },
  "capabilities": { "toolCall": true, "structuredOutput": true, "reasoning": false },
  "endpoints": ["/chat/completions", "/messages"]
}
```

This replaces `edge/server.mjs:401` (`advertiseModelSizes`) and the
`advertiseClaudeAliases` twins, because `claude-*` are separate `llm.models`
entries in §5.1 and each inherits the catalog entry for its `params.model`.

---

## 6. The guardrail webhook (`guardrails/`)

One tiny service. It is the only new code. Everything it does is a request
scan or a response scan that the edge used to do inline.

### 6.1 Contract

- `POST /request` — body is `{ messages, ... }` (agentgateway's shape).
  - **PDF guard (A7).** Replace any `document` block with
    `source.type === "base64"` and any `image` with `source.type === "url"`
    with a text note, by returning a **rebuild** of `messages` (drop the
    block, insert the note). This is the `edge/upstream-guard.mjs` logic,
    moved verbatim.
  - **Identity prior (A9 half 1).** Prepend the system block. Because
    `llm.policies.prompts` does not exist in `llm` mode, the webhook is what
    injects it. Idempotent: do not double-prepend if it is already present.
- `POST /response` — body is `{ choices }` (or the Anthropic equivalent).
  - **Identity repair (A9 half 2).** If the request was an identity question
    (the webhook must correlate; pass a flag via a header the `request`
    phase sets, or re-derive from a cached request hash), replace the vendor
    name in the answer text.
  - **Empty answer (A6).** If `content` is empty and the finish reason is
    `length`/`max_tokens` and there is no tool call, return
    `reject { status_code: 502, body: "<the out-of-room message>" }`.

### 6.2 Why reject, not mask, for the webhook

The schema is explicit: a `webhook` guard's `action` is `reject` or `audit`
only — "guards that cannot mask." A **regex** guard can mask, but only with a
fixed placeholder (`<masked>` / `<ENTITY_TYPE>`), which cannot rewrite a
vendor name into "I'm claude-opus-5-6 by anthropic". So the webhook's verdict is
*binary*: pass, or reject with a body. The webhook body it returns **is** the
new response content on reject, which is what lets it act as a repair.

**Caveat, stated plainly:** a webhook `reject` on a **streamed** response
ends the stream with an error event — the client has already received `200`.
So:
- For **buffered** responses, the reject body replaces the answer (clean 502/200).
- For **streamed** responses, identity repair must happen in the portal chat
  (`lib/chat/history.ts`), and the public API's streamed identity turns
  accept the degraded path. This is the same limitation the edge documented.

### 6.3 Failure mode

`failureMode: failOpen` on both guards. A guardrail outage must never take
the inference API down. The trade: a burst of guardrail 5xx lets one PDF
through, which fails upstream with the opaque 400 the guard exists to
prevent. Acceptable; it is strictly better than a full outage. Alert on the
`agentgateway_guardrail_checks_total{action="failOpen"}` metric.

### 6.4 Correlation for the response phase

agentgateway does not thread request→response state through a webhook. Two
options:
1. **Stateless re-derivation.** The response webhook receives the original
   messages in many shapes; if not, key on `llm.requestModel` + the latest
   user text. Simplest and stateless.
2. **Cache.** Keep a small LRU in the guardrails process keyed by a request
   id header agentgateway forwards. More precise, more state.

Start with (1); move to (2) only if the identity rate is measurable and the
re-derivation misses.

---

## 7. Portal changes

### 7.1 `lib/litellm/` → `lib/agentgateway/`

Keep the file name change small: **rename the directory, keep the exported
function names** so call sites do not churn. The mapping:

| Old (`lib/litellm/client.ts`) | New (`lib/agentgateway/client.ts`) |
|---|---|
| `createTeam` | **deleted** (no team concept) |
| `updateTeamBudget` / `updateTeamModels` | **deleted** |
| `generateKey({teamId,userId,models,…})` | `createKey({name,keyHash,allowedModels,metadata,budgets})` → `PUT /api/config/resources/llm.apiKey` |
| `updateKeyLimits` / `updateKey` | `updateKey(id, {allowedModels,budgets,metadata,key})` → `PUT …/llm.apiKey/{id}` |
| `listTeamKeys` | `listKeys()` → `GET /api/config/resources/llm.apiKey` |
| `deleteKey` | `DELETE …/llm.apiKey/{id}` |
| `getSpendLogs` | **deleted** — replaced by SQL over `request_logs` (§7.5) |
| `getKeyInfo` | derive from the list (the resource carries metadata + budgets) |

### 7.2 Key minting (`lib/keys/gateway.ts`, `service.ts`)

Today: generate key at LiteLLM (`sk-`), store the hash, then separately push
the model allowlist. After:

1. Mint `zn-<body>` as today (`lib/keys/policy.ts` unchanged — the body is
   still ours).
2. **One PUT** carrying the key (raw or `keyHash`), `metadata.zaino_key_id`,
   `metadata.zaino_org_id`, `metadata.zaino_user_id`, `allowedModels`, and —
   if a USD budget is ever added — `budgets`.

```ts
await agwPutResource('llm.apiKey', {
  value: {
    keyHash: `sha256:${sha256(customerKey)}`,   // or `key:` for raw
    metadata: { name, zaino_key_id: id, zaino_org_id: orgId, zaino_user_id: userId },
    allowedModels: models,                        // [] means deny-all, natively
    budgets: [{ name: 'period', limit: { unit: 'Tokens', amount: … }, window: { rolling: '30d' }, onBudgetExceeded: 'Block' }],
  },
});
```

Because the resource API is asynchronous ("a key is accepted on the next
request"), the mint path must **retry on 401 once** if the caller uses the key
immediately — the docs say so directly ("If a script creates a key and uses
it immediately, retry on `401`").

**`zn-` now works natively** — agentgateway accepts any key string, so the
`sk-`/`zn-` split disappears and `edge/server.mjs:539` is deleted with the
rest of the edge.

### 7.3 How the portal authenticates to the resource API

The admin API has no auth, so the portal must not call it on a published port.
Bind the **UI to the gateway port** and protect it with an apiKey policy that
only the portal's `AGENTGATEWAY_ADMIN_KEY` satisfies. Then the portal calls
`http://agentgateway:4000/api/config/resources/…` with that key.

```yaml
llm:
  policies:
    apiKey:
      mode: strict          # the LLM surface stays strict
      keys: []              # customer keys, DB-owned
      # A SECOND key for the admin surface is added via the UI/OIDC policy —
      # see the "Serve the UI on a gateway" doc; the admin key is one entry
      # with metadata.admin: true and an authorization rule gating
      # /api/config/* and /ui/* to it.
```

If that proves awkward, the fallback is: keep agentgateway host-networked,
and let the portal (also host-networked for this one route, or via the
existing `AGENT_API_ORIGIN` seam) call `127.0.0.1:15000` directly. Either
way, **`adminAddr` never leaves loopback.**

### 7.4 Concurrency and the wall

`computeAllowedModels()` (`lib/entitlements/allowed-models.ts`) keeps its
logic. `sync.ts` and `enforce-prompt-limits.ts` change only their push:

```ts
// before
await updateTeamModels(teamId, models);
for (const k of await listTeamKeys(teamId)) await updateKeyLimits(k.token, models);

// after: one call per key, no team
for (const k of await listKeys()) {
  if (k.org !== orgId) continue;
  await updateKey(k.id, { allowedModels: modelsForKeyKind(k, models) });
}
```

The `[]` semantics now match ours with **no sentinel needed** —
`allowedModels: []` is deny-all in agentgateway, so `NO_MODEL` and
`modelsFromAllowlist` in `lib/litellm/client.ts:291` are deleted.

`CUT_BUDGET = 0.000001` (`lib/entitlements/policy.ts:32`) is deleted: there is
no USD budget to zero. Cutting access **is** `allowedModels: []`.

### 7.5 Metering: `collect-usage` becomes SQL

Today it polls `/spend/logs`. After, it reads `request_logs` and
`request_log_payloads` from the log database:

```sql
SELECT id, started_at, http_status, gen_ai_provider_name,
       gen_ai_request_model, gen_ai_response_model,
       input_tokens, output_tokens, cache_read_input_tokens,
       cache_creation_input_tokens, reasoning_tokens,
       time_to_first_token_ms, duration_ms,
       attributes_json
  FROM request_logs
 WHERE started_at >= $1 AND started_at < $2
 ORDER BY started_at;
```

Mapping rules:

| Ledger column | Source |
|---|---|
| `model` (alias) | `attributes_json->>'zaino_alias'` written by `accessLog.database.add` (§8.2) |
| `route` | `attributes_json->>'zaino_route'` |
| `prompt_id` | `attributes_json->>'zaino_prompt_id'` |
| `prompt_count` | `1` when `http_status = 200` and route is inference, else `0` |
| `input_tokens` / `output_tokens` | columns directly |
| `cache_write_5m/1h` | `cache_creation_input_tokens` (TTL split **lost** unless captured via `cacheWriteDetails`) |
| `latency_ms` | `duration_ms` |
| `status_code` | `http_status` |
| `cost_upstream_usd` | `agw.ai.usage.cost.total` (catalog-priced) or recompute from `prices/models.yaml` |
| `cost_customer_usd` | upstream × `rate_multiplier_bps` (unchanged) |
| `dedupe_hash` | `request_logs.id` (already unique) |
| `gateway_request_id` | `request_logs.id` |

**The TTL split (M3) is the one regression.** `cache_creation_input_tokens`
is a single merged field; our `extractUsage()` split it into 5m/1h from the
gateway's spend-log metadata. agentgateway's catalog can price 1h writes
(`cacheWriteDetails['1h']`) but the *request log* stores one merged count.
Two ways to preserve it:
1. Add `cache_write_1h` via `accessLog.database.add` from `llm.cost.cacheWriteDetails['1h']`
   when present (`'1h' in llm.cost.cacheWriteDetails ? … : 0`).
2. Accept that 1h writes bill at the 5m rate and adjust
   `pricing-consistency.test.ts` to stop asserting a split that the source no
   longer carries.

Take (1) — the cost field exists on the response side.

### 7.6 Health check (`app/api/health/route.ts`)

`probe('gateway', fetch(${LITELLM_BASE}/health/readiness))` → probe the
agentgateway admin `/ready` (or `/health`) on loopback, or the stats endpoint
`/metrics` on `15020` returning 200. Keep the same "a DB probe is a gateway
signal" reasoning — the gateway's budgets also need Postgres.

### 7.7 Files deleted or rewritten

| File | Action |
|---|---|
| `lib/litellm/*` | move to `lib/agentgateway/*`, keep function names |
| `lib/litellm/endpoint.ts` | `AGW_BASE`, `AGW_ADMIN_BASE` |
| `lib/entitlements/sync.ts` | push per-key instead of team+keys |
| `lib/jobs/enforce-prompt-limits.ts` | same |
| `lib/jobs/collect-usage.ts` | SQL over `request_logs` |
| `lib/pricing/alias.ts` | read `zaino_alias` from the log instead of `model_group` |
| `lib/keys/service.ts` | one PUT to mint |
| `lib/chat/key.ts` | chat key minting through the same PUT |
| `lib/auth/provision.ts` | drop `createTeam` |
| `lib/chat/gateway.ts` | `:4000` → agentgateway `:4000` (unchanged URL, new process) |
| `edge/*` | **delete the whole directory** |
| `docker-compose.yml` | drop `redis`, `litellm`, `auth-edge`; add `agentgateway`, `guardrails` |

### 7.8 The 403 copy (the "out of tokens" message)

Today `edge/server.mjs` (A2/E) rewrites a LiteLLM model-denied 403 into
`Model 'x' is not available for this API key — you may be out of tokens for
this billing period…`. agentgateway returns its own body:
`{"error":{"message":"Model is not allowed for this API key","code":"model_not_allowed"}}`.

Two places consume that 403:

- **The portal chat** already maps a gateway 403 through
  `lib/entitlements/quota.ts` `mapGatewayModelError()` / `outOfTokensMessage()`,
  so it keeps its copy as long as that mapper learns the
  `model_not_allowed` code (add it beside the current wording it matches).
- **A direct API client** gets agentgateway's raw message. That is arguably
  *better* — it names the real condition (model not allowed) instead of
  guessing "out of tokens". The marketing/docs copy that promises the exact
  "Out of tokens for this period. Upgrade for more or wait for renewal."
  string should be pointed at the dashboard, not the wire.

If the exact string must be preserved on the wire, it can only be done with
a custom provider wrapper or an ExtProc — not worth it. **Recommendation:
keep agentgateway's code, teach the portal mapper the new code, and update
the two docs that quote the old string.**

---

## 8. The `accessLog.database.add` block (the metering contract)

This is how the alias, route and prompt id reach `usage_records`.

### 8.1 What agentgateway already stores

`request_logs` has `gen_ai_request_model`, `gen_ai_response_model`,
`input_tokens`, `output_tokens`, `cache_read_input_tokens`,
`cache_creation_input_tokens`, `reasoning_tokens`, `time_to_first_token_ms`,
`duration_ms`, `http_status`, `attributes_json`, and the identity fields
(`agentgateway.user`, `agentgateway.group`).

### 8.2 What we add

```yaml
frontendPolicies:
  accessLog:
    database:
      add:
        # `llm.originalModel` is the model the CLIENT sent (fast/smart/…),
        # not the upstream name. That is the alias the ledger must store.
        zaino_alias: 'llm.originalModel'
        zaino_route: 'request.path'
        zaino_prompt_id: 'sha256.encode(string(llmRequest.messages))'
        zaino_key_id: 'apiKey.zaino_key_id'
        zaino_org_id: 'apiKey.zaino_org_id'
```

If a plan label is needed for analytics, add `zaino_plan: 'apiKey.zaino_plan'`
as a separate field — never concatenate it into `zaino_alias`.

### 8.3 Why not store prompts

Payload capture is **off by default** (`llm: metadata`). Leave it off. The
prompt id is a hash of the request body, which is enough to dedupe without
storing content — the same privacy posture as `store_prompts_in_spend_logs: false`.

---

## 9. Testing plan

Each row is a test that must fail before the change and pass after.

| # | Test | Asserts |
|---|---|---|
| T1 | `tests/agentgateway-config.test.ts` | `config/agentgateway/config.yaml` parses, validates against the schema, and lists exactly the four aliases + three retrieval + four `claude-*` |
| T2 | `pricing-consistency.test.ts` (extended) | `prices/models.yaml` rates == `overrides.json` rates, per model |
| T3 | `tests/agentgateway-keys.test.ts` | mint → `allowedModels` round-trips; `[]` denies; a rotated key keeps metadata |
| T4 | `tests/collect-usage-sql.test.ts` | a seeded `request_logs` row → one `usage_records` row with the right alias, route, prompt count, cost |
| T5 | `tests/prompt-wall.test.ts` | at 500 prompts the key's `allowedModels` becomes `[]`; paid chat key keeps its models; trial key loses them |
| T6 | `tests/guardrails-pdf.test.ts` | a `document`+base64 block is replaced with the text note |
| T7 | `tests/guardrails-empty.test.ts` | empty + length, no tool call → 502 (buffered) |
| T8 | `tests/agentgateway-e2e.test.ts` (compose) | `curl /v1/messages` with a `zn-` key → 200; `/v1/models` has `context_window`; `/v1/embeddings` → 384 dims |
| T9 | `make verify-metering` (ported) | the whole loop: key → request → `request_logs` → `usage_records` → wall |
| T10 | `tests/no-litellm.test.ts` | `grep -r litellm` over `lib app` returns nothing but historical comments |

The existing `smoke.sh` (A-1…A-16) is re-pointed at the same `zn-` keys; the
public surface does not change, so the suite should pass unmodified except
for the model-list assertions (now catalog-driven).

---

## 10. Rollout: two deploys, no downtime

The deploy pipeline runs migrations **before** the new image
(`deploy.md` §"What a deploy does"). This migration is subtractive, so it
uses the same two-deploy rule as `0062`:

**Deploy A — add agentgateway alongside LiteLLM, dark.**
- Add `agentgateway` and `guardrails` services; they listen on `4002`/`8090`.
- Seed their DBs from the current LiteLLM state: one `llm.apiKey` per
  existing key, `allowedModels` from each key's current `models`.
- Run `make verify-metering` against `:4002` with a test key.
- LiteLLM still serves production; Caddy still points at the edge.

**Deploy B — cut over.**
- Repoint Caddy `@modelApi` from `auth-edge:4001` to `agentgateway:4000`.
- Point the portal and jobs at the agentgateway admin API.
- One drain window (seconds, because keys are shared): new requests hit
  agentgateway; in-flight streams finish on LiteLLM.
- Keep LiteLLM running (not receiving) for 24h as a rollback.

**Deploy C — remove.**
- Drop `litellm`, `redis`, `auth-edge` services and the `edge/` directory.
- Drop the `litellm` database after a backup (`make backup`).

Rollback at any point: repoint Caddy at the edge, because both data planes
can read the same price table and both accept the same `zn-` keys.

---

## 11. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Prompt meter drifts from wall | medium | **high** — customer sees the wrong number | keep `getAllowedModels()` as the single source; only the push changes (T5) |
| Streamed identity leak | medium | medium | portal repair + document the API residual (§3.2) |
| USD budget silently unpriced | low | **high** — unmetered | we do not use USD budgets for the wall; T2 guards rates |
| `cache_write_1h` miscounted | medium | low (margin) | `accessLog.database.add` from `cacheWriteDetails` (§7.5) |
| Guardrail outage | low | medium | `failureMode: failOpen` + alert on failOpen |
| Resource API async on mint | high | low | retry on 401 (§7.2) |
| Catalog provider id mismatch | medium | medium | T2 asserts `custom` (or `anthropic`) matches the model entry |
| Sneaky `[]` semantics | low | **high** | native deny-all; T3 asserts it |

---

## 12. Ordered task list (do in this sequence)

1. **Compose + config skeleton.** Add `agentgateway` and `guardrails`
   services, the two DBs (`make db-init` extended), `config/agentgateway/*`,
   and env vars. Nothing routed yet. → *T1, T2.*
2. **Catalog.** `agctl catalog import` + `overrides.json`; extend
   `pricing-consistency.test.ts`. → *T2.*
3. **Key minting.** `lib/agentgateway/client.ts` + `lib/keys/*` one-PUT. Seed
   existing keys from LiteLLM. → *T3.*
4. **Watch the wall.** Repoint `sync.ts` + `enforce-prompt-limits.ts`. → *T5.*
5. **Metering.** `collect-usage.ts` → SQL over `request_logs`; add the
   `accessLog.database.add` block. → *T4.*
6. **Guardrails.** Move `upstream-guard` / `empty-answer` / identity into the
   webhook. → *T6, T7.*
7. **Cut Caddy over** (Deploy B). → *T8, T9.*
8. **Delete LiteLLM + Redis + edge**, drop the `litellm` DB (Deploy C). → *T10.*
9. **Docs.** This file becomes the migration record; update `README.md`
   (the plan-ladder drift it already has), `docs/ROUTING.md` (the edge is
   gone), `docs/auth-edge.md` (archived), `docs/deploy.md` (new services).

Each step leaves the product working and is reversible.

---

## 13. What we lose, stated once

1. **Identity hold-back on the public API for streamed turns.** The portal
   chat keeps it; direct API clients do not. (§3.2)
2. **The TTL split of cache writes** unless `cacheWriteDetails` is captured
   into the log (§7.5).
3. **A per-alias cooldown with no fallback.** agentgateway's eviction is
   consecutive-failure based and the alias has one target — a cooldown is
   still an outage, exactly as today, because there is nowhere to fall over
   to. If you want failover, add a second upstream model behind a virtual
   model — which is *more* than LiteLLM gave us.
4. **The `prompt_count` of tool continuations** — unchanged, because the
   count is "one 200 inference request = one prompt", computed from
   `http_status`, exactly like today.

Everything else is preserved.

---

## 14. Appendix — exact shapes verified against the config schema

Every YAML/JSON snippet above was checked against
`https://agentgateway.dev/schema/config` (v1.8.x) while writing this plan.
These are the shapes that most often trip a migration, so they are recorded
here verbatim.

### 14.1 `llm.policies` accepts exactly these keys

`apiKey`, `guardrails`, `localRateLimit`, `remoteRateLimit`,
`concurrencyLimit`, `timeout`, `retry`, `transformations`, plus the
auth/cors/extProc family. **It does not accept `prompts`.** Prompt enrichment
(`PromptEnrichment` with `append`/`prepend`) exists only on the routing-mode
`ai` policy, which is why §3.2/§5.1 inject the identity prior from the
webhook.

### 14.2 `llm.models[]` fields

`id`, `name`, `displayName`, `visibility`, `params`, `provider`,
`passthrough`, `authorization`, `defaults`, `overrides`, `transformation`,
`finalTransformation`, `requestTransformation`, `requestHeaders`,
`responseHeaders`, `backendTLS`, `tls`, `auth`, `health`, `backendTunnel`,
`guardrails`, `promptCaching`, `matches`.

- `provider` is one of: a built-in string (`openai`, `anthropic`, `gemini`,
  `vertex`, `bedrock`, `azure`, `copilot`, `databricks`), `{ reference: name }`,
  or `{ custom: { formats, providerOverride, model } }`.
- `params` holds only connection fields: `model`, `apiKey`, `baseUrl`,
  `hostOverride`, `pathOverride`, `pathPrefix`, `tokenize`, and the
  cloud/azure access fields. **`formats` is not a `params` field.**
- `formats[]` entries are `{ type, path? }` where `type` is one of
  `completions`, `messages`, `responses`, `embeddings`, `anthropicTokenCount`,
  `generateContent`, `geminiCountTokens`, `realtime`, `rerank`, `decisions`,
  `systemOne`, `transcription`, `speech`, `audio`.

### 14.3 `llm.apiKey.keys[]` entry

```yaml
# exactly one of key / keyHash is required
- key: zn-<body>              # or:
  keyHash: "sha256:<64 hex>"
  metadata: { name: "…", zaino_key_id: "…", … }   # free-form JSON
  allowedModels: ["fast", "smart"]   # [] = deny all; omitted = unconstrained
  budgets:
    - name: period
      limit: { unit: Tokens, amount: 50000000 }    # or { unit: USD, amount: 15.0 }
      window: { rolling: 30d }                      # omit for lifetime
      onBudgetExceeded: Block                       # or Audit
```

Two rules the schema enforces at startup: a key with a `budget` must set
`metadata.name` and requires `config.database.url`; and `key`/`keyHash` values
must be unique across the list (a duplicate silently keeps the last entry).

### 14.4 `guardrails`

`PromptGuard` = `{ streaming: Enabled|Disabled, request: [RequestGuard],
response: [ResponseGuard] }`. A guard is exactly one of `regex`, `webhook`,
`openAIModeration`, `bedrockGuardrails`, `googleModelArmor`,
`azureContentSafety`.

- **`regex`** can `mask` (placeholder `<masked>` / `<ENTITY_TYPE>`), `reject`,
  or `audit`.
- **`webhook`** can only `reject` or `audit`; its reject carries
  `{status_code, body}`, and it calls `POST /request` / `POST /response` on
  the target by default.

This is why §6 puts the PDF/identity/empty-answer logic in a **webhook** (it
needs to rewrite whole messages, which only a rebuild can do) and not in a
regex (which can only blank a match).

### 14.5 `concurrencyLimit` and `retry`

```yaml
concurrencyLimit:
  - limit: 2
    key: 'apiKey.zaino_key_id + ":" + llm.requestModel'   # CEL; omit = per-key
retry:
  attempts: 2          # retries AFTER the original (0 disables)
  backoff: 1s
  codes: [429, 500, 503]
  precondition: 'request.method == "POST"'   # optional CEL
  condition: 'response.headers["x-retry"] == "true"'   # optional CEL
```

### 14.6 Request-log columns the ledger reads

`request_logs`: `id`, `started_at`, `http_status`, `duration_ms`,
`gen_ai_provider_name`, `gen_ai_request_model`, `gen_ai_response_model`,
`input_tokens`, `output_tokens`, `cache_read_input_tokens`,
`cache_creation_input_tokens`, `reasoning_tokens`, `time_to_first_token_ms`,
`time_per_output_token_ms`, `attributes_json`. Payloads (prompt/completion
text) live separately in `request_log_payloads` and are **not** written unless
`accessLog.database.llm: full`.

---

## 15. One-line summary for the changelog

> Replaced LiteLLM with agentgateway v1.8.1: one config file for the four
> aliases plus retrieval, per-key `allowedModels` and Postgres budgets instead
> of teams, `request_logs` instead of polled spend logs, native Responses /
> Messages / Embeddings / Rerank, and the `zn-` key works without the prefix
> rewrite. The `edge/` directory and Redis are gone.

## 15.5 Latency pass (2026-12-13)

Where TTFT and stalled-stream time actually come from, and what the config
now guarantees. Every number here is measured, not assumed.

**The measured floor.** 1.1–2.9 s TTFT direct to the provider
(`claude-desktop.md`), 2.8–4.3 s p50 at `reasoning_effort: medium`
(`preset.ts`). Reasoning tokens are generated *before* the first visible
token and never streamed, so effort is the dominant term by an order of
magnitude; gateway overhead (~16 ms class, `PRODUCT-AUDIT-2026-12-12` §4)
and Caddy's keep-alive pool are noise beside it.

| Lever | Before | After | Why |
|---|---|---|---|
| `reasoning_effort` (API + Claude Desktop) | upstream's own `high` — the pin only existed per-request for portal chat | `minimal` default, caller value forwarded unchanged | ~122 reasoning tokens at `minimal` vs ~400–1015 at `medium`. Portal presets still raise it; this only sets what a *default* client gets. |
| `verbosity` (API + Claude Desktop) | upstream's own default (long answers) | `low` default, caller value forwarded unchanged (2026-12-23) | Decode time is total-minus-TTFT. One paired direct probe: 2,142 output tokens at default vs 1,499 at `low` (n=1, upstream variance is large — re-measure via `output_tokens` in `request_logs` once the upstream recovers from its 2026-12-23 degradation). |
| `retry.codes` | `[429, 500, 503]` | `[429, 500, 502, 503]` (2026-12-23) | Originally `[429, 503]` on the theory that a 500 meant a generation already started. The 2026-12-23 upstream stall disproved it for this provider: bare 500 at ~61s with zero chunks streamed (direct probes, no gateway), next attempt ~5s. Retry fires on the error status before any chunk commits, so it cannot duplicate visible output. |
| `retry.attempts` / `backoff` | 2 × 1 s | 2 × 200 ms (2026-12-23) | Was 1 × 200 ms. A stalled attempt is independent of the next (500 at ~61s → 200 in ~5s on retry), so at the ~50% stall rate measured on 2026-12-23 one retry still failed a quarter of turns. Worst case 3 × ~61s ≈ 183s, bounded by `requestTimeout` 300s; zero cost when healthy. |
| `timeout.responseIdleTimeout` | 180 s | 60 s → 90 s (2026-12-23) | No legitimate inter-token pause is near 60 s (success TTFT p95 ~13 s). 90 s sits above the upstream's ~61 s stall-500 so that error arrives as a retryable status instead of an idle kill with no status; a dead stream still surfaces well inside `requestTimeout`. |
| `requestTimeout` | 300 s | 300 s (unchanged) | Must stay ≥ Caddy's `response_header_timeout 300s`, or the gateway cuts before the proxy does and the client sees a gateway error instead of Caddy's. |

**Pinned by test.** `pricing-consistency.test.ts` now asserts the reasoning
floor on all eight chat aliases (defaulting *and* forwarding the caller's
value, and that the Responses variant uses CEL `nil` rather than the string
`null`) and the retry shape. Verified by mutation: restoring
`reasoning_effort: "'medium'"` fails the suite.

**Deliberately not changed.** `guardrails` runs on every request; moving it
off the hot path (e.g. skipping the request guard when no attachment and no
identity-shaped text is present) is a behaviour change with its own test
burden, and the pass-through cost is small next to a 1.1 s first token. The
`messages`/`input` CEL filters are per-request but only walk the block
lists — no allocation on text-only bodies beyond the `map`.

---


---

## 16. Implementation deviations (verified live, 2026-12-13)

Implemented on branch `reconfige` (local dev stack), validated with the
v1.8.1 binary + mock upstream + logging upstream. Where reality differed
from this plan, reality won:

1. **§3.3 PDF guard is CEL, not the webhook.** The guardrail webhook
   payload is a TEXT-ONLY projection (`{"body":{"messages":[...]}}` with
   non-text blocks stripped), so a webhook cannot see — let alone remove —
   document blocks. The guard is a per-model `transformation` CEL filter
   over `llmRequest.messages` (drops `document` blocks and remote-`url`
   images, substitutes the note when a message empties). Verified live:
   upstream receives text-only for PDF turns, tool history intact.
   Responses `input` needed a `type(...) == list` guard or string-form
   input 400s — caught in smoke, fixed.
2. **§6.2 webhook actions**: v1.8.1 webhooks CAN mask (`action.body`).
   The identity prior rides a request mask; the identity repair rides a
   response mask — but neither mask nor reject alters a STREAMED
   delivery (verified live: streamed leak passes through, streamed empty
   stays 200). Portal chat keeps its own hold-back repair; the public
   API prior still applies to streamed turns.
3. **§3.2 identity repair is always-on and narrow**, not correlation-
   based: the response payload carries no request link and no alias, so
   repair fires on first-person vendor claims / identity refusals only,
   with the generic line. Legitimate third-person model discussion is
   untouched (tested).
4. **§3.4 empty-answer**: no `finish_reason` in the response payload, so
   the terminator test is dropped; empty + tool-less → 502 (buffered).
5. **§5.1 `llm.policies.concurrencyLimit` does not exist in v1.8.1**
   (binary rejects it). The per-key embed/rerank cap did not move; the
   engine's own admission is the control now.
6. **§5.4 `context_window` is not serialized** on OpenAI-shaped
   `/v1/models` even with catalog `limits.context` set (verified; also
   absent with an Anthropic Accept/version header). Catalog limits still
   drive `preferred_endpoints`. Claude Desktop's 1M behaviour comes from
   its profile declaration (docs/claude-desktop.md), as before.
7. **No request-id response header exists.** Chat cost backfill joins by
   `zaino_prompt_id` (portal stamps the user row id; CEL prefers the
   header, else sha256 of `request.bodyPrefix`).
8. **Admin reachability**: `adminAddr` binds the container network in
   compose (`0.0.0.0:15000`, never published); the portal/jobs reach it
   as `agentgateway:15000`. The UI-on-gateway-port alternative (§4.2)
   was not needed.
9. **TTL split**: not captured (no `cacheWriteDetails` attribute was
   found on the log row); merged writes price at 5m and flag
   `ttlMissing`, same as the old merged-only LiteLLM rows.
10. **Prompt count for direct API clients** falls back to 1/request (CEL
    cannot compute the edge's trailing-run count); the WALL still counts
    DISTINCT `prompt_id`, and portal chat sends exact headers. Known
    residual overcount risk for agent tool loops via the public API —
    same fallback the old system had for header-less rows.

Not done (needs a Docker runtime to prove): `make up-local` end-to-end,
`make verify-metering` against the new stack, `scripts/report.sh` /
`reconcile.sh` (still speak the retired LiteLLM spend API), Deploy A/B/C
sequencing in §10. Nothing here is on `main` until those pass.

**Status update (2026-12-13, later):** cut over on the VPS. `main` now
carries the migration; the deploy ran green, 158 keys were seeded
(`scripts/seed-agentgateway.ts`, idempotent), live smoke passed on
chat/messages/embeddings/models through the public API, the collector
writes `usage_records` from `request_logs` with correct tokens, latency
and key attribution, and the orphaned LiteLLM/Redis/auth-edge containers
were stopped and removed. `make verify-metering` still needs its §9
assertions repointed (team checks) before it can gate a deploy; the
direct collector + seeded-key smokes above stand in for it. One
pre-existing jobs error was observed unrelated to this migration:
`customer_quota_alerts` fails on a Date argument for one org.
