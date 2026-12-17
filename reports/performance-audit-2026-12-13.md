# Performance audit — chat API & coding APIs (2026-12-13)

Host: production VPS (`/opt/gateway`, 2 vCPU / 3.8 GiB RAM, load ~0.23 at audit time).
Window: LiteLLM SpendLogs + portal `usage_records`/`messages`, last 14–30 days (~10k inference requests),
plus live streaming probes from the VPS with the master key (trivial prompt, 11 calls), Caddy access-log
aggregates (24 h), and EXPLAIN ANALYZE on the portal chat preflight queries.

## Paths audited

| Surface | Path | Hops |
|---|---|---|
| Portal chat UI | browser → Caddy (`/api/chat`) → portal Next.js → LiteLLM (`:4000` direct) → upstream | 2 proxies after Caddy |
| Coding API (chat) | client → Caddy (`api.`) → auth-edge `:4001` → LiteLLM `:4000` → upstream | `config/Caddyfile:100`, `edge/server.mjs` |
| Coding API (messages) | same, `/v1/messages` (Claude Code / Desktop) | edge buffers + sanitizes body |
| Coding API (responses) | same, `/v1/responses` → edge shim → `/v1/chat/completions` (Codex) | `edge/responses-shim.mjs` |

## Headline verdict

**The gateway is not the latency problem. The upstream model's thinking time is.**
Gateway overhead (Caddy + edge + LiteLLM + portal preflight) measures in the low tens of
milliseconds; first-token times are 1–4 s at p50 and 30–75 s at p95, and chat totals run
5–43 s at p50 by alias. Three config choices manufacture most of that time:

1. Every alias pins `reasoning_effort: medium` + `verbosity: high` (`config/litellm.yaml:70-71` and
   siblings). Reasoning tokens are generated *before* the first visible token and are never streamed
   (`supports_reasoning: false`), so TTFT silently includes all deliberation. The config's own
   measurements: `minimal ≈122` reasoning tokens vs `medium ≈400–1015` on a trivial prompt.
2. Portal chat sets no default output cap, so `smart`/`fable` answers average **7–9k output tokens** —
   decode time is the majority of total chat latency.
3. Retries compound (`num_retries: 6` per deployment + router `num_retries: 2` + retry policy 3 on
   timeout/429), which stretches the tail: a sick upstream is retried several times at up-to-600 s
   timeouts each before the user sees anything.

## Measured numbers

### Live probes (from VPS, streaming, "Reply with exactly: ok", `max_tokens 1024`)

| Call | TTFT samples | Notes |
|---|---|---|
| Direct LiteLLM loopback, `fast` chat | 1.97 s, 2.10 s, 1.28 s | no Caddy/edge |
| Public edge, `fast` chat | 3.36 s, 2.14 s, 3.51 s | Caddy + edge + LiteLLM (n small; ranges overlap direct) |
| Public edge, `smart` chat | 1.51 s, 1.09 s | upstream variance dominates alias ordering at n=2 |
| Public edge, `fast` messages | 2.20 s, 2.00 s | |
| Public edge, `fast` responses (shim) | 2.17 s | shim adds nothing measurable |

Non-generation overhead, same box: LiteLLM `/v1/models` loopback 5–11 ms vs public-through-edge
62–93 ms (TLS + Caddy + edge models rewrite); portal `/api/health` ~5 ms; edge health <1 ms.
Edge body inspection (2–3× JSON parse/stringify of coding-sized bodies) benchmarks at <10 ms even
for ~600 KB bodies — a non-issue.

### SpendLogs, 14 days, success only

Chat completions (`acompletion`) — TTFT = `completionStartTime − startTime`:

| Alias | n | TTFT p50 | TTFT p95 | Wall p50 | Wall p95 | avg prompt tok | avg out tok |
|---|---|---|---|---|---|---|---|
| fast | 196 | 2.84 s | 32.4 s | 3.94 s | 33.0 s | 4,529 | 1,115 |
| smart | 493 | 4.29 s | 60.4 s | 5.85 s | 61.8 s | 203,817 | 1,340 |
| frontier | 47 | 4.27 s | 74.6 s | 5.41 s | 88.6 s | 2,030 | 2,486 |
| fable | 435 | 3.64 s | 10.2 s | 4.67 s | 15.9 s | 381,587 | 533 |
| fable responses | 279 | 3.75 s | 42.9 s | 6.99 s | 52.2 s | 170,978 | 933 |

Anthropic messages (coding agents) — `completionStartTime` is unreliable here (3 ms p50 for
fast/fable/frontier; only `smart` looks sane), so wall time (`endTime − startTime`) is the honest
metric:

| Alias | n | Wall p50 | Wall p95 | avg prompt tok | avg out tok |
|---|---|---|---|---|---|
| fast | 1,872 | 2.43 s | 23.1 s | 146,459 | 723 |
| smart | 2,232 | 2.80 s | 17.8 s | 127,113 | 353 |
| frontier | 1,978 | 1.54 s | 26.2 s | 160,394 | 835 |
| fable | 2,013 | 2.18 s | 15.7 s | 174,437 | 494 |

Prompt-cache reality check (`usage_records`, 14 d): coding routes serve ~49% of prompt tokens from
cache, yet still carry six-figure *fresh* input per request (e.g. `smart` messages: ~144k fresh +
~134k cached on average). Median output per coding turn is tiny (9–250 tokens) — agents pay a full
prefill + reasoning round-trip per tool step, so **per-turn TTFT is the product's felt latency**.

### Portal chat UI (`messages.latency_ms`, 30 d — upstream portion only, see caveat 2)

| Alias | n | Total p50 | Total p95 | avg in tok | avg out tok |
|---|---|---|---|---|---|
| fast | 76 | 5.5 s | 38.1 s | 6,504 | 1,133 |
| smart | 27 | 16.6 s | 177.5 s | 15,858 | 6,961 |
| frontier | 19 | 43.0 s | 190.2 s | 5,606 | 6,007 |
| fable | 38 | 37.9 s | 167.0 s | 12,914 | 9,027 |

8.1% of assistant turns ended in `error` (fast 12.6%, smart 23%, fable 20% of their turns);
28 of 31 errors are upstream `BadRequestError`. A failed turn is the worst latency outcome:
full wait, no answer.

### Portal preflight (before the upstream call)

`POST /api/chat` runs ~15 sequential DB operations before `openStream`
(auth → verified-email → DB-backed rate limit → `getAllowedModels` (subscription + token-sum +
prompt-count aggregates) → conversation → settings → credential decrypt → capability reads →
history → 2× appendMessage). Measured with EXPLAIN ANALYZE at current scale (8.2k usage rows,
381 messages): each staple query executes in **<1 ms**; planning dominates (~1–3 ms). Total
preflight is tens of milliseconds today — **not** the bottleneck, but it grows linearly with the
ledger and is invisible in current telemetry.

## Findings, ranked

### Chat API (portal)

1. **Reasoning floor is the TTFT floor.** `reasoning_effort: medium` is pinned per deployment;
   the portal preset enum (`preset.ts:30`) only offers medium/high/max, so interactive chat cannot
   go below medium even if a user wants snappy. Live trivial-prompt TTFT is 1.3–3.5 s, almost all
   of it silent reasoning + upstream queue.
2. **No default output cap → decode-dominated totals.** `gateway.ts` sends `max_tokens` only when a
   preset sets it (Anthropic path defaults to 8192). `smart`/`fable` chat turns average 7–9k output
   tokens at `verbosity: high`.
3. **No TTFT telemetry.** `messages.latency_ms` starts at `route.ts:499` (just before the upstream
   fetch) and ends at last token: preflight and web-search time (up to ~6 s when search is on,
   `web-search.ts:26`) are excluded, and first-token time is unknowable from stored data.
4. **8% turn error rate**, dominated by upstream 400s whose sanitized client message discards the
   error code (`gateway.ts safeErrorDetail`) — currently undiagnosable from data.
5. **History is resent whole** (40 turns, `route.ts:108`; past images replayed as base64 every turn,
   `service.ts historyForModel`). No compaction/summarization. Acceptable at today's prompt sizes
   (fast chat avg ~6.5k in), a slow ratchet per conversation.
6. Small blocking reads before first token that need not block: attachment linking +
   char-count writes are awaited (`route.ts:483-489`) though already best-effort; `appendMessage`
   costs 2 sequential queries ×2 messages.

### Coding APIs (public edge)

7. **Giant contexts are structural.** The edge advertises `context_window: 1,048,576`
   (`edge/server.mjs:282-291`), so coding clients rationally accumulate 150–380k-token histories
   before compacting. ~49% cache-hit helps but fresh prefill per turn remains six figures.
   Bucketed wall p50 is roughly flat vs prompt size (cache + tiny outputs); p95 grows with size.
8. **Tail latency is upstream + retries.** p95 wall 16–27 s (messages) and p95 TTFT 32–75 s
   (acompletion) at p50s of 2–6 s. Compounded retries (finding 3 in the verdict) multiply exactly
   these tails.
9. **TTFT telemetry broken for `/v1/messages`** (`completionStartTime` ≈ start). Caddy already logs
   `up_lat_ms` per request (`Caddyfile:148`) — scrape that instead.
10. Edge/Caddy mechanics are healthy: `flush_interval -1` everywhere, SSE excluded from compression
    (`Caddyfile:44,179`), keep-alive pools sized (edge 256 sockets, Caddy 64/host), shim is
    per-chunk translation with no measurable overhead (2.17 s probe ≈ direct).

### Platform

11. Box is idle (load 0.23, LiteLLM 1.34 GiB of 3.8 GiB, 2 workers confirmed) but thin: 2.0 GiB of
    4 GiB swap already used and disk at 81% (19 G free). Current traffic (~700 requests on the
    busiest day) fits easily; a 10× burst would swap-thrash before it CPU-saturates.
12. Single LiteLLM deployment per alias: router `cooldown_time: 60` means one sick alias = 60 s of
    hard failures for every key, no fallback exists.

## Recommendations

### P0 — chat response time (largest wins first)

| # | Change | Expected effect | Risk / effort |
|---|---|---|---|
| 1 | Default `reasoning_effort` per surface: chat `fast` → `low` (try `minimal`), `smart` stays `medium`; allow the dial in presets (extend `REASONING_EFFORTS`) | TTFT −30–60% on fast chat (reasoning tokens are pre-first-token); also cuts billed reasoning tokens | Quality on hard prompts — validate with `scripts/probe-latency.py` + spot checks; effort is one config line per deployment |
| 2 | Default output caps in `gateway.ts` when no preset: e.g. fast 2048, smart 4096 (+4000 headroom already added); `verbosity: medium` on the fast deployment | Chat totals −30–50% on smart/fable (decode dominates); `finishReason: length` already surfaces | Long answers truncate — visible to user, raisable in settings |
| 3 | `num_retries: 0` on chat deployments; keep router retry_policy (timeout 2–3) only | p95 TTFT stops multiplying; failures surface in seconds not minutes | Transient upstream blips fail fast instead of transparent retry — acceptable interactively |
| 4 | Instrument TTFT + preflight: `startedAt` at handler entry; first-delta timestamp in `relayStream` → `messages.meta.ttftMs/preflightMs`; scrape Caddy `up_lat_ms` for coding TTFT | Next audit measures instead of infers | Small, safe; do before/after P0-1/2 to prove gains |

### P1

| # | Change | Expected effect |
|---|---|---|
| 5 | Product decision: advertise a smaller effective `context_window` (e.g. 256k) so coding clients compact earlier, or keep 1M and accept six-figure fresh prefill per turn | Coding p95 wall down; fresh-token cost down materially. Risk: mid-task context loss — A/B by client if possible |
| 6 | Parallelize independent preflight reads (`resolveSettings`, wall, conversation) and move attachment writes after stream open; cache `getAllowedModels` aggregates per-org ~30 s or maintain counters | −10–30 ms/turn today, more as ledger grows; removes per-turn full-window aggregates |
| 7 | Log upstream error code/type server-side in `safeErrorDetail` (client message unchanged); chase the 28 BadRequest turns | Converts 8% silent failures into a diagnosable list |
| 8 | Interactive first-byte budget: portal streaming `response_header_timeout` 300 s → ~180 s with a clear retryable error | Bounds worst-case "is it dead?" staring; keep 300 s on the public API where agents legitimately reason long |

### P2

| # | Change |
|---|---|
| 9 | Second LiteLLM deployment for `fast` (fallback + no 60 s single-point cooldown outage) |
| 10 | Resize box to 4 vCPU / 8 GiB before the next traffic push; alert on disk >85% and swap use |
| 11 | Cap replayed image bytes in `historyForModel` (e.g. last N image turns / byte budget) — regresses TTFT linearly per long image chat |
| 12 | 30 s in-edge cache for `/v1/models` rewrite (62–93 ms → ~5 ms); cosmetic |

## Already healthy — don't touch

- SSE hygiene end-to-end (flush per write, no compression on stream paths, `X-Accel-Buffering: no`).
- `LITELLM_LOG=ERROR`, `store_prompts_in_spend_logs: false`, no dead prometheus callback.
- DB indexes match every measured preflight query shape (all <1 ms execution).
- Portal chat bypasses the auth-edge (internal `sk-` key, one hop saved); identity block is static
  text, so it does not bust the upstream prefix cache per turn.
- `modify_params: true` message sanitization (agentic-loop reliability) — CPU cost is unmeasured
  but small next to prefill; revisit only if workers saturate.

## Caveats

- Portal `latency_ms` excludes preflight + search; coding TTFT from SpendLogs is invalid for
  `anthropic_messages` (used wall time there instead).
- Live probes are n=1–3 per call; upstream variance is high (smart beat fast in samples).
- 14-day window includes bursty days (Dec 8–10); medians are steadier than p95s.
- `usage_records.input_tokens` vs SpendLogs `prompt_tokens` differ slightly by window/pipeline;
  both agree prompts are six-figure on coding routes and ~49% cache-served.

## Appendix — implemented 2026-12-13 (same day)

All P0 and the P1 items were implemented together:

- **P0-1** `fast` interactive chat now defaults to `reasoning_effort: low`
  (`lib/chat/preset.ts: defaultReasoningEffort`), preset enum extended with
  `minimal`/`low`. Coding API unaffected (deployments still pin `medium`).
- **P0-2** Per-alias default output caps in `lib/chat/gateway.ts`
  (fast 2048, smart 4096, frontier/fable 8192, +4000 reasoning headroom);
  `fast`/`claude-fast` deployment verbosity `high` → `medium`.
- **P0-3** `num_retries: 0` on all 8 chat deployments; router `retry_policy`
  is the single retry layer (test inverted to lock this).
- **P0-4** `messages.meta` now records `preflightMs` and `ttftMs` per turn
  (`route.ts` entry anchor → upstream-open / first delta-or-reasoning event).
- **P1** Edge advertises `context_window: 262144` (upstream still serves 1M;
  shapes client compaction only). Chat preflight parallelized (wall ∥
  ownership, settings ∥ free-reserve with refund-on-throw, history read
  overlaps capability/search, attachment bookkeeping no longer blocks first
  token). Upstream error type/code now logged server-side from
  `safeErrorDetail` (message content never logged; client copy unchanged).

Verification: full portal suite 1,824 tests green, edge suites 94 green,
targeted tsc clean.
