# Product audit — every surface, 12 December 2026

Scope: the public API, the portal chat, the CLI, the VS Code extension, the
docs/marketing surfaces that describe them. Read from the tree at `main`
(`5525b5b`), the published artefacts (npm `zaino-ai@4.0.1`, the served
`zaino-1.0.1.vsix`), and live probes against production from this machine.

Two kinds of finding: **wrong** (a promise the product does not keep) and
**weak** (a real gap that costs growth or trust). Each has the evidence it was
established from. Numbers measured today are separated from numbers quoted in
older documents, because the older performance audit is from 2 Nov.

---

## 1. Live measurements

Five samples per route, TTFB in seconds, from a European client.

| Route | samples | median |
|---|---|---|
| `api.zaino-ai.com/v1/models` (anonymous → 401) | 0.348 · 0.125 · 0.632 · 0.156 · 0.148 | **0.156** |
| `api.zaino-ai.com/v1/chat/completions` (bad key → 401) | 0.205 · 0.144 · 0.112 · 1.202 · 0.109 | **0.144** |
| `zaino-ai.com/` | 0.269 · 0.355 · 0.336 · 0.216 · 0.260 | **0.269** |
| `zaino-ai.com/pricing` | 0.147 · 0.134 · 0.194 · 0.243 · 0.236 | **0.194** |
| `zaino-ai.com/docs` | 0.158 · 0.230 · 0.163 · 0.156 · 0.254 | **0.163** |
| `zaino-ai.com/models` | 0.134 · 0.217 · 0.127 · 0.229 · 0.108 | **0.134** |
| `zaino-ai.com/status` | 0.186 · 1.286 · 0.163 · 0.157 · 0.147 | **0.163** (one 1.3 s outlier) |
| `zaino-ai.com/chat` | 0.145 · 4.915 · 0.216 · 0.212 · 0.713 | **0.216** (one 4.9 s outlier) |
| `zaino-ai.com/api/v1/models` (bad key → 401) | 0.122 · 0.222 · 0.129 · 0.204 · 0.229 | **0.180** |

Page weight (uncompressed HTML): `/` 269 KB · `/cli` 236 KB · `/docs` 179 KB ·
`/pricing` 139 KB · `/download` 114 KB · `/models` 86 KB.

What this says:

- **The gateway's own overhead is not the problem.** A 401 that never reaches
  inference costs 110–630 ms, which is LiteLLM's key lookup, not the edge —
  consistent with the November audit (edge ~1–2 ms, LiteLLM 15–45 ms, tail from
  Postgres). The 1.2 s and 2.5 s outliers on first contact are worth a log line,
  not a rewrite.
- **Nothing public is cacheable.** Every marketing page answers
  `cache-control: private, no-cache, no-store, must-revalidate`, because
  `SiteNav` awaits `currentUser()` (`portal/components/marketing/site-nav.tsx:24`)
  and the layout is therefore per-request. No CDN, no edge cache, and a cold
  first render measured 2.9 s. This is the single largest latency lever on the
  marketing surface and it is a component-level decision, not infrastructure.

---

## 2. Wrong — promises the product does not keep

Ordered by how much they cost.

### W1. The CLI page and the download page disagree about the CLI, by a whole major version

- `/cli` (live): `npm install -g zaino-ai`, **v4.0.1**, `ZAINO_API_KEY`,
  sign-in state under `~/.zaino`.
- `/download` (live, same site): **v3.0.76** ×4 and **`CLINE_API_KEY`** ×2, from
  `portal/lib/content/clients.ts:27` and `:37`.

The CLI page's own header says this exact class of drift is why it exists
(`portal/lib/content/cli.ts:1-17`). It fixed one half and left the other reading
from the stale module. Either delete `CLI` from `clients.ts` and have the
download page read `portal/lib/content/cli.ts`, or both read one constant.

`CLINE_API_KEY` is not read by the shipped CLI. The published tarball exports
`ZAINO_API_KEY` (`README.md:80` of the package, and `--help`). A customer who
follows the download page sets an env var that does nothing.

### W2. The published npm README tells users to install a package that does not exist

From `zaino-ai@4.0.1` tarball (`README.md`):

```
npm i -g zaino-cli      →  404 on npm (verified)
```

and the sign-in section says the key is written to **`~/.cline/data`** (three
occurrences), which is also where `postinstall.mjs:35` and `bin/zaino` actually
put it (`ZAINO_DIR ?? ~/.cline`). Meanwhile `portal/lib/content/cli.ts:29-30`
advertises `~/.zaino` and `~/.zaino/data`.

So three artefacts state three different install/state paths, and the one the
user receives first (npm) is the wrong install command. The README is inside the
tarball, so this needs a `4.0.2` publish, not a website edit.

### W3. The Claude Code snippet on `/docs` points at a base URL that 404s

`portal/components/docs/docs-data.ts:342` and `:353`:

```
ANTHROPIC_BASE_URL="https://api.zaino-ai.com/v1"
```

The Anthropic SDK appends `/v1/messages` to that base, so the request lands on
`/v1/v1/messages`. Measured: **404**. The correct value is the apex,
`https://api.zaino-ai.com`, which `docs-migration.tsx:33` and the README both
use. Verified live: `/docs` renders both values on the same page.

This is the primary developer-acquisition snippet. It fails for every Claude Code
user who copies it, and the failure looks like a broken key.

### W4. The changelog ships desktop installers that are not on the server

`portal/lib/changelog/entries.ts:184-196` (v1.1.5) promises macOS `.dmg`
(Apple Silicon + Intel), Windows `.exe` (x64 + ARM64), Linux `.AppImage`/`.deb`/
`.rpm` (x86_64 + ARM64), "mirrored on our server under `/downloads/v1.1.5`".

- `/downloads/zaino-desktop-mac-arm64.dmg` → **404**
- `/downloads/zaino-desktop-win-x64.exe` → **404**
- `/downloads/v1.1.5/zaino-desktop-mac-arm64.dmg` → **404**
- `/api/downloads` (the machine index) lists **one** file: the `.vsix`.

Either the files ship or the entry is rewritten to say the desktop client is not
out yet. The download page already records that this exact section was pulled
once for the same reason (`portal/app/(marketing)/download/page.tsx:29-31`).

### W5. The status page measures three things and only measures two

`portal/lib/status/probe.ts`:

- `api` → `GET LITELLM_BASE/health/readiness`
- `edge` → `GET LITELLM_BASE/health/readiness`  ← **the same call, line 97**
- `portal` → `SELECT 1` on Postgres

So the "API gateway" and "Credential edge" rows are one measurement shown twice,
the "Portal" row is a database ping rather than a portal request, and no probe
leaves the box. A visitor cannot use this page to learn whether
`api.zaino-ai.com` is reachable from where they are — which is the only question
a status page answers.

Fix: probe `https://${API_DOMAIN}/v1/models` (a 401 is a healthy answer) and
`https://${PORTAL_DOMAIN}/api/health` from the portal process, keep the DB ping
as an internal row, and cache the result for 30–60 s (see P2).

### W6. `/docs` still says an exhausted plan pauses the chat

`portal/components/docs/docs-data.ts:96-97` (`POOL_NOTE`, rendered at
`docs-keys.tsx:83`): *"When they run out, every model on that plan pauses until
the next period."*

Since 0066 that is false: the prompt wall empties `apiModels` only, and paid
chat is unlimited (`allowed-models.ts:417-433`, and `lib/content/faq.ts:34`
states the opposite). Two live pages, two contradictory answers to the same
question. The FAQ is right.

### W7. Per-minute limits are advertised in the label dossier and not enforced

The Startup Act deck's verified data says *"Limites par minute et par clé : Pro
600 requêtes / 1,5 M tokens ; Max 600 / 4 M ; Enterprise 1 200 / 8 M"*. The
plan rows carry those numbers, and `lib/entitlements/sync.ts:230-231` pushes
`rpm: null, tpm: null, concurrency: null` on every sync, with a comment saying
this is deliberate ("the allowlist is the ONLY request-blocking control").
`/docs` also lists `429 — Budget, RPM, or TPM ceiling hit`.

Either the numbers are enforced or they leave the dossier and the error table. A
public institution reading 600 req/min and then seeing no limiter is a small
credibility problem, not a technical one.

### W8. The published rate table is a placeholder and says so only in its own file

`prices/models.yaml` header: *"AiPilot publishes no per-token pricing of its own,
so these are the Claude-equivalent list rates … placeholders until a real invoice
arrives."* Those numbers (`fast` $1.00/$5.00 …) are what `/models` prints as
*"the list rates"* (`app/(marketing)/models/page.tsx:101`), and
`MARKET-RESEARCH-PRELABEL.md` §D.2 measures Haiku 5.5 at $0.10/$0.50 — 10×
lower.

A developer comparing Zaino to the vendor's own page concludes Zaino is 10×
expensive, then that the plan multiplier applies on top. The page needs either
the measured rates or an explicit "these are not the vendor's list prices"
sentence. Commit `989dedd` labelled the cost basis; it did not relabel the rate
table.

### W9. `TRIAL` in the docs module is superseded, and a test keeps it alive

`portal/components/docs/docs-data.ts:86-93` still says: unlimited tokens, 15
keys, models `smart/frontier/fable`, daily cap 15M. The DB says (0061): 50
prompts shared between chat and API, 5 keys, `token_limits {smart: 30M}`,
`trial_days 3`.

`portal/tests/docs-truth.test.ts:155-176` asserts the stale values **against
migration 0049**, which 0061 supersedes — so the guard that is supposed to catch
drift is itself pinned to history. Nothing renders `TRIAL` today (verified: no
import outside the test), so this is a landmine rather than a live lie. Delete
the constant and the test case, or repoint both at 0061.

---

## 3. Weak — real gaps, ordered by leverage

### P1. The extension is not installable the way an extension is installed

- `marketplace.visualstudio.com/items?itemName=zaino.zaino` → **404**
- `open-vsx.org/api/zaino/zaino` → **404**

So the only install is a 14.5 MB `.vsix` download from `/download`. Consequences:
no listing, no search discovery, no update channel, no reviews, and every user
must re-download to upgrade. This is the cheapest large win on the VS Code
surface: a publisher account, `vsce publish`, and the existing release workflow
does the rest.

The source is also **untracked** (`git status`: `?? zaino-ide/`). The 1.0.1 VSIX
on the server has no source in git; if that machine dies, the extension is gone.

### P2. CI does not run the test suite

`.github/workflows/deploy.yml` runs: refuse-dirty → fast-forward → `make
db-migrate` → `verify-caddy` → `verify-edge` → engine image build → rebuild →
health. There is **no `npm run typecheck` and no `npm test`**. The portal holds
3,053 assertions and none of them can block a deploy. A TypeScript error or a
broken pricing fact reaches production through a green run.

`make verify-edge` was added because a missing check shipped; the portal has the
same shape of exposure today.

### P3. No error tracking and no metrics

- No Prometheus (deliberately removed — `litellm.yaml:595-599`).
- No Sentry or equivalent in `portal/package.json`.
- The status page is the only visibility, and §W5 applies.

A production exception in a chat route, a checkout callback or the collector is
invisible until a customer writes. The ledger is a metering surface, not an
alerting one. Minimum: an error sink (Sentry/GlitchTip) plus one alert on
`collect_usage` lag and one on 5xx rate at Caddy.

### P4. Latency is collected and never shown

`collect-usage.ts` now reads `request_duration_ms` into `usage_records.latency_ms`
(G2, fixed). Nothing reads it: `components/dashboard/usage-view.tsx:73` still
carries the comment *"The collector writes `latency_ms` as NULL — latency is not
measured"* and the column was removed on that basis.

The data exists. A p50/p95 per route on `/dashboard/usage`, and the same number
on `/status`, turns a support call into a reading. It is also the number that
would let you answer "is `frontier` slower than `smart`?" with evidence rather
than the November audit's 4-sample table.

### P5. Retry multiplication is still configured at three levels

`config/litellm.yaml`: `num_retries: 6` per deployment (eight rows),
`router_settings.num_retries: 2` (:529), `litellm_settings.num_retries: 2`
(:557). The November audit flagged 6×2×2 = 24 possible billable attempts per
client POST and recommended one level. The 6 is still there. With one deployment
per alias, retries mostly convert a failure into a longer failure.

### P6. Body limits disagree by 3×

- Edge: `MAX_BODY_BYTES = 32 * 1024 * 1024` (`edge/server.mjs:1434`)
- Caddy on the model vhost: `max_size 10MB` (`config/Caddyfile:72`)

So 10 MB is the real ceiling and the edge's 32 MB branch is unreachable. The
November audit measured ~1.2 s of buffering for a 2 MB body; at 10 MB that is
~6 s of dead time before the first token, on the one surface where a slow start
is fatal. If long agent transcripts are the target market, stream the body and
parse only the leading chunk to resolve the alias.

### P7. The public API is three routes

`/api/v1`: `usage`, `models`, `webhooks`. Missing for anyone doing more than a
hello-world: key list/create/revoke, per-key scoping, org/member reads, a
machine-readable error reference, an OpenAPI document, and any client SDK. The
docs are good; the surface they document is thin. `docs/api-v1.md` even lists
the "we may add fields" rule — which is the right promise, with nothing behind
it yet.

Also: `README.md:22-25` still promises *"no per-minute rate limits, no concurrency
ceilings"* (behind the `claude-*` note, `README.md:23` carries the same claim for
the pool). Embeddings and rerank are capped at **2 concurrent per key**
(`edge/server.mjs:150`) and 429 with `Retry-After`. `docs/ROUTING.md:55-58`
documents this; the README and the rate table do not.

### P8. Marketing pages are uncacheable (§1)

`SiteNav` awaits the session to render "Dashboard" instead of "Sign in". That one
decision makes every brochure page dynamic: no CDN, no ISR, 269 KB of HTML on
`/`, 0.2–0.3 s TTFB from Europe and 2.9 s cold. Render the nav without the
session (a client island reading a cookie-free `/api/me` on mount, or an edge
middleware rewrite) and the whole marketing surface becomes static.

`/status` is worse: `force-dynamic` with 24 sequential probes, 120 ms apart
(`probe.ts:28-45`) — ~1.2 s of server work per request, and the 1.3 s outlier
above is exactly that. Cache it for 30 s.

### P9. Two migrations share number 0013

`0013_device_codes.sql` and `0013_prompt_limits.sql`. The ledger keys on
**filename**, so both ran, in alphabetical order. Harmless today; this is the
same class of collision the migration-numbering note records, and the next author
who trusts the prefix will hit it.

### P10. The README is the stale document now

`README.md` vs the tree today:

| README says | reality |
|---|---|
| "Five public plans and a hidden trial" + Solo/Starter/Pro/Team/Business table with token pools | three public plans priced in prompts (0061), plus free and trial |
| "49 pages · 95 API routes" | 51 pages · 102 `route.ts` |
| "56 forward-only SQL migrations" | 67 |
| "95 files, 1,473 assertions" | 119 files, 3,053 `expect(` |
| "11 operator documents" | 14, and the table omits `api-v1.md` and `invoices.md` |
| D17 described as a staff rail | true, but the table still leads with it while the card rail is the only self-serve one |

The README is the repo's front door and the document an investor or a maintainer
opens first. It is now the least accurate file in `docs/`.

### P11. The Enterprise row sells things nothing implements

`plans.features` for `enterprise` carries `{"sso": true, "audit_api": true,
"priority_support": true}` (0061). There is no OIDC/SAML code anywhere, and
`/admin/audit` is staff-only — there is no customer-facing audit API. Until
Enterprise is signed nothing leaks, but the row is a promise the code cannot
keep. Either implement SSO/OIDC (the CPO roadmap's P1 #8) or drop the keys.

### P12. The launch code is still uncapped

`0045`: `ZAINO-LAUNCH-3M`, `max_redemptions = 0` (unlimited), valid to
2027-01-20, 3-day trial, 1M fast tokens. Signup now auto-starts the trial for
every new account (`lib/auth/provision.ts:173`), so the code's job is done by a
better mechanism and the uncapped row is pure tail risk on a code that has
already been pasted into a VS Code manifest. Cap it and let it expire.

---

## 4. Surfaces that are in good shape

Worth stating so the fixes above are read in proportion.

- **The metering contract.** One message = one prompt, counted `DISTINCT` on a
  body-hash `prompt_id`, verified across all three wire formats and against
  production rows. Retries collapse; a regenerate counts 0. This is the product
  claim and it is the most carefully built thing in the tree.
- **The gateway edge.** Fail-closed, stream-only, no credentials in logs, 16 ms
  class overhead, keep-alive pool, per-key concurrency only where CPU is local.
  The November findings on SSE gzip and `reasoning_effort: max` are both fixed
  in the tree (`Caddyfile` `@compressible`; `reasoning_effort: medium`).
- **The `zn-` boundary and the free tier.** Signup now provisions the trial
  (`provision.ts:173`), the free tier is a DB row with a daily counter and
  atomic reserve/refund, and the prompt wall is one function read by sync,
  enforce and `/api/v1/usage`, so they cannot disagree.
- **Webhooks.** HMAC with the timestamp inside the signature, literal-URL SSRF
  check, `redirect: manual`, lease-based delivery, stable event ids. Better than
  most paid APIs' first version.
- **The alias-only surface.** No upstream model name in `usage_records`, docs,
  pricing or the answer wrapper. The `fable` leak is an open item, not a design
  regression (see §5).

---

## 5. Unverified, and what would settle it

1. **`fable` vendor leak rate.** The last measurement was 2–3/3 with the
   shipping prompt. Needs 4 authenticated probes per tier against production;
   no valid key in this session.
2. **Mobile apps.** The roadmap says the iOS and Android apps are live but never
   reference `zaino-ai.com`. Store listings are not reachable from here.
3. **Dodo rail.** `DODO_PAYMENTS_ENVIRONMENT=test_mode` and the products are
   test-mode ids (0063). Whether a live-mode product set exists cannot be
   checked without the dashboard.
4. **Desktop installers.** §W4 is about what the server serves. Whether the
   binaries exist in `Louay0007/zaino-desktop` releases was not checked.
5. **Extension behaviour.** Verified at the bundle level (endpoints, strings).
   The sign-in flow, the model picker and the gateway call were not exercised in
   a real VS Code window.

---

## 6. What I would do, in order

| # | Fix | Effort | Why first |
|---|---|---|---|
| 1 | Claude Code snippet → apex base URL (`docs-data.ts:342,353`) | 10 min | A broken primary snippet costs exactly the audience the product is for |
| 2 | `/download` reads `lib/content/cli.ts`; delete the stale `CLI` const | 30 min | Two live pages, one product, two versions |
| 3 | Publish `zaino-ai@4.0.2` with the README's install line and state dir corrected | 1 h | It is what every npm user reads before anything else |
| 4 | Remove the v1.1.5 installer entry, or publish the files | 30 min | Changelog promises downloads that 404 |
| 5 | Status page: three real probes, cached 30 s | 2 h | The one page whose whole job is not lying |
| 6 | `POOL_NOTE` says chat pauses | 5 min | Contradicts the FAQ on the same site |
| 7 | `typecheck` + `vitest` in `deploy.yml` before the rebuild | 1 h | 3,053 assertions currently gate nothing |
| 8 | Rate table: measured rates, or a visible disclaimer | 1 h | The one page a buyer can check against the vendor in one click |
| 9 | Latency percentiles on `/dashboard/usage` | half day | The data is already collected |
| 10 | Publish the extension to the Marketplace; commit `zaino-ide/` | 1 day | Discovery, updates, and a backup of the source |
| 11 | Retry policy in one place; cap `num_retries` at 2 | 30 min | Bounded blast radius on a wobble |
| 12 | Cacheable marketing nav | 1 day | Largest latency lever on the acquisition surface |
| 13 | README rewritten from the tree | 2 h | It is the front door |
| 14 | Enterprise features row: implement or drop | — | An honest catalogue |

Items 1–8 are all in the "a stranger reads this before deciding" class. None of
them is a feature; each is the product telling the truth about itself.
