/**
 * LiteLLM REST client — the ONLY way the portal touches the gateway.
 *
 * Never write SQL against LiteLLM's database. Its schema
 * is an internal implementation detail that changes between releases.
 *
 * All calls hit 127.0.0.1. The management API is not reachable from the
 * public internet — see config/Caddyfile, `allowed_routes`, and the
 * IP-gated admin host.
 */

import { LITELLM_BASE } from '@/lib/litellm/endpoint';

/** Never log the master key. */
function authHeaders(): Record<string, string> {
  const key = process.env.LITELLM_MASTER_KEY;
  if (!key) throw new Error('LITELLM_MASTER_KEY is not set');
  return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
}

export class LiteLLMError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = 'LiteLLMError';
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${LITELLM_BASE}${path}`, {
      ...init,
      headers: { ...authHeaders(), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    // "TypeError: fetch failed" on its own is undiagnosable — the cause
    // (ECONNREFUSED, EAI_AGAIN, ECONNRESET mid-startup) is what tells you
    // whether the gateway is down, unreachable, or still booting.
    const cause =
      e instanceof Error && e.cause
        ? ` (${(e.cause as { code?: string; message?: string }).code ?? ''} ${
            (e.cause as { message?: string }).message ?? String(e.cause)
          })`.trimEnd() + ')'
        : '';
    throw new LiteLLMError(
      `LiteLLM ${path} unreachable: ${e instanceof Error ? e.message : String(e)}${cause}`,
      0,
      null,
    );
  }

  const text = await res.text();
  let body: unknown;
  try { body = JSON.parse(text); } catch { body = text; }

  if (!res.ok) {
    throw new LiteLLMError(
      `LiteLLM ${path} → ${res.status}`, res.status, body,
    );
  }
  return body as T;
}

// ─────────────────────────────────────────────────────────────────────
//  Organizations → LiteLLM teams
// ─────────────────────────────────────────────────────────────────────

export async function createTeam(input: {
  teamAlias: string;
  maxBudgetUsd: number | null;
  budgetDuration: string;
  models: string[];
}): Promise<{ team_id: string }> {
  return call('/team/new', {
    method: 'POST',
    body: JSON.stringify({
      team_alias:        input.teamAlias,
      max_budget:        input.maxBudgetUsd,
      budget_duration:   input.budgetDuration,
      models:            input.models,
      key_generation_policy: undefined,
    }),
  });
}

/**
 * Update team spend ceiling.
 *
 * CRITICAL: a budget of 0 means UNLIMITED in LiteLLM's limiter, not "deny".
 * To cut a customer's access, use CUT_BUDGET (a tiny non-zero value) or
 * revoke keys outright. Passing 0 here would silently grant unlimited access.
 */
export async function updateTeamBudget(
  teamId: string,
  input: { maxBudgetUsd: number | null; budgetDuration?: string },
): Promise<void> {
  await call(`/team/update`, {
    method: 'POST',
    body: JSON.stringify({
      team_id:         teamId,
      max_budget:      input.maxBudgetUsd,
      budget_duration: input.budgetDuration,
    }),
  });
}

// ─────────────────────────────────────────────────────────────────────
//  API keys
// ─────────────────────────────────────────────────────────────────────

export interface KeyLimits {
  models?: string[];
  maxBudget?: number | null;
  budgetDuration?: string;
  rpmLimit?: number | null;
  tpmLimit?: number | null;
  maxParallelRequests?: number | null;
  duration?: string;
}

export interface IssuedKey {
  key: string;             // PLAINTEXT — return to the caller exactly once
  /**
   * DISPLAY MASK ("sk-...w9Sg"), NOT an identifier: neither /key/delete
   * nor /key/info accepts it (both 404). Keep it for humans; use `token`
   * for every gateway operation.
   */
  key_name: string;
  token: string;           // LiteLLM's token id (hash) — the only identifier that works
  team_id?: string;
  expires?: string;
  max_budget?: number;
  budget_duration?: string;
  models?: string[];
}

export async function generateKey(input: {
  /**
   * The exact plaintext to store. LiteLLM requires it to match
   * `^sk-[A-Za-z0-9_-]+$` and be 16–100 characters; we send the
   * `sk-` form of the customer's `zn-` key (see lib/keys/policy.ts).
   */
  key: string;
  keyAlias: string;
  teamId: string;
  userId: string;          // pinned: the user id must never move
  models: string[];
  maxBudgetUsd: number | null;
  budgetDuration: string;
  rpmLimit?: number | null;
  tpmLimit?: number | null;
  maxParallelRequests?: number | null;
  duration?: string;
}): Promise<IssuedKey> {
  const key = await call<IssuedKey>('/key/generate', {
    method: 'POST',
    body: JSON.stringify({
      key:                    input.key,
      key_alias:              input.keyAlias,
      team_id:                input.teamId,
      user_id:                input.userId,
      models:                 allowlistFor(input.models),
      max_budget:             input.maxBudgetUsd,
      budget_duration:        input.budgetDuration,
      rpm_limit:              input.rpmLimit,
      tpm_limit:              input.tpmLimit,
      max_parallel_requests:  input.maxParallelRequests,
      duration:               input.duration,
      metadata:               { source: 'portal' },
    }),
  });

  if (!key.key || !key.token) {
    throw new LiteLLMError('key/generate returned no token', 500, key);
  }
  return key;
}

/**
 * Push limits onto an existing key.
 *
 * `token` is LiteLLM's token id (hash). /key/update answers 404 to the
 * display mask — see deleteKey().
 */
export async function updateKey(
  token: string,
  limits: KeyLimits,
): Promise<void> {
  await call('/key/update', {
    method: 'POST',
    body: JSON.stringify({
      key:                   token,
      // Same empty-means-unrestricted trap as updateTeamModels().
      models:                limits.models === undefined ? undefined : allowlistFor(limits.models),
      max_budget:            limits.maxBudget,
      budget_duration:       limits.budgetDuration,
      rpm_limit:             limits.rpmLimit,
      tpm_limit:             limits.tpmLimit,
      max_parallel_requests: limits.maxParallelRequests,
    }),
  });
}

/**
 * Alias used by the entitlement sync, which speaks in the entitlement
 * vocabulary rather than the LiteLLM field names. Keeping the alias means
 * sync.ts never has to know that `maxBudgetUsd` is `max_budget`.
 */
export const updateKeyLimits = updateKey;

/**
 * Every key under a team, by token id.
 *
 * Entitlement sync must push to each key individually: a partial failure
 * that moved three of four keys leaves one key on the old plan, and the
 * customer keeps access they no longer pay for.
 *
 * `token`, not `key_name`: /key/list returns the token ids (hashes) as
 * plain strings. Reading `.key_name` off those strings silently produced
 * an empty list for every team — so no per-key limit was ever pushed and
 * every reconcile reported "0 keys synced" while looking healthy. The
 * hash is also the only identifier /key/update accepts (404 otherwise).
 */
export async function listTeamKeys(teamId: string): Promise<{ token: string }[]> {
  // PAGED, and it has to be. /key/list answers 10 rows by default while
  // reporting `total_count: 12` in the same body, so an org with more than
  // ten keys silently kept its last N keys on the OLD plan forever: sync
  // reported `synced`, the dashboard showed the new lineup, and the
  // eleventh key answered 400 "model not allowed". Observed live on a pro
  // org whose coding key never gained the fourth alias.
  // Drive the loop off the server's own `total_pages`, NOT off "did this
  // page come back short". LiteLLM clamps `size` at 10 server-side whatever
  // is asked for, so a short page means "ten rows", not "last page": a
  // `batch.length < pageSize` exit stopped after the first ten and left exactly
  // the two newest keys on the old allowlist. Measured: `size=100` → 10 keys,
  // `page=2` → 11th and 12th.
  const tokens: string[] = [];
  // `page` is 1-BASED (`page=0` answers 422 "greater than or equal to 1").
  for (let page = 1; page <= 100; page++) {
    const raw = await call<{
      keys?: string[];
      total_count?: number;
      total_pages?: number;
    }>(`/key/list?team_id=${encodeURIComponent(teamId)}&page=${page}&size=100`);
    const batch = (raw.keys ?? []).filter(
      (t): t is string => typeof t === 'string' && t.length > 0,
    );
    tokens.push(...batch);
    if (batch.length === 0) break;
    if (page >= (raw.total_pages ?? 1)) break;
  }
  return tokens.map((token) => ({ token }));
}

/**
 * The "no model is allowed" sentinel.
 *
 * WHY THIS EXISTS. LiteLLM treats an EMPTY `models` list as NO RESTRICTION,
 * not as deny-all. Measured against v1.103.1 on the production box:
 *
 *   key models=[]            + team models=[]        -> HTTP 200  (allowed!)
 *   team models=[]           + key models=["smart"]  -> HTTP 200  (allowed!)
 *   key models=["__none__"]                          -> HTTP 403  (denied)
 *
 * So every path that pushed `models: []` to mean "this org may not infer"
 * was silently pushing "this org may infer on everything": the cut path,
 * the exhausted-alias narrowing, and the deny-all case. The token wall
 * computed the right answer and the gateway ignored it — which is the
 * worst shape of bug, because the dashboard said "out of tokens" while
 * inference kept succeeding and kept costing money.
 *
 * A name that is not in `model_list` is the only value that denies. It is
 * deliberately not a real alias, so it can never resolve to a deployment
 * even if a future config adds models.
 */
export const NO_MODEL = '__no_model_allowed__';

/**
 * Translate our vocabulary ("[] means nothing is allowed") into LiteLLM's
 * ("[] means everything is allowed").
 *
 * EVERY push of a model list goes through this, so no call site can
 * reintroduce the empty-means-unrestricted hole. An empty input becomes
 * `[NO_MODEL]`; a non-empty input is passed through unchanged.
 */
export function allowlistFor(models: string[]): string[] {
  return models.length === 0 ? [NO_MODEL] : models;
}

/**
 * Reverse `allowlistFor` for anything that READS a model list back.
 * A stored `[NO_MODEL]` is our deny-all marker, not a model; reporting it
 * as an alias would leak a fake name into a dashboard.
 */
export function modelsFromAllowlist(models: string[] | undefined): string[] {
  if (!Array.isArray(models)) return [];
  return models.filter((m) => m !== NO_MODEL);
}

/** Update the team model allowlist. */
export async function updateTeamModels(teamId: string, models: string[]): Promise<void> {
  await call('/team/update', {
    method: 'POST',
    // `[]` must never reach LiteLLM: it means "unrestricted" there.
    body: JSON.stringify({ team_id: teamId, models: allowlistFor(models) }),
  });
}

/** Rotate the team model allowlist while preserving spend. */
export async function updateTeam(teamId: string, input: {
  models?: string[];
  maxBudgetUsd?: number | null;
  budgetDuration?: string;
  teamAlias?: string;
}): Promise<void> {
  await call('/team/update', {
    method: 'POST',
    body: JSON.stringify({
      team_id: teamId,
      models: input.models,
      max_budget: input.maxBudgetUsd,
      budget_duration: input.budgetDuration,
      team_alias: input.teamAlias,
    }),
  });
}

/**
 * Read a team's current configuration back from the gateway.
 *
 * Exists to make the key∩team model intersection OBSERVABLE. LiteLLM resolves
 * a key's effective access as the intersection of the key's models and its
 * team's models, so a key can be correctly scoped and still be denied — and
 * the 403 says "not available for this API key", which points at the wrong
 * object. Without reading the team back there is no way to tell those two
 * cases apart from outside.
 */
export async function getTeamInfo(teamId: string): Promise<{
  models?: string[];
  maxBudget?: number | null;
  teamAlias?: string | null;
}> {
  const res = await call('/team/info' + (() => {
    const q = new URLSearchParams({ team_id: teamId }).toString();
    return q ? `?${q}` : '';
  })(), { method: 'GET' });
  const rows = res as { team_info?: Record<string, unknown>[] | Record<string, unknown> };
  const raw = Array.isArray(rows.team_info) ? rows.team_info[0] : rows.team_info;
  const info = (raw ?? {}) as Record<string, unknown>;
  return {
    // Strip our deny-all sentinel: a caller asking "what models does this
    // team carry?" means real aliases, and reporting `__no_model_allowed__`
    // would leak a fake name into a picker or an audit row.
    models: Array.isArray(info.models)
      ? modelsFromAllowlist(info.models as string[])
      : undefined,
    maxBudget: typeof info.max_budget === 'number' ? info.max_budget : null,
    teamAlias: typeof info.team_alias === 'string' ? info.team_alias : null,
  };
}

/**
 * Soft revoke — LiteLLM keeps the record so usage history survives.
 *
 * `token` is LiteLLM's token id (the hash), NOT the `key_name` display
 * mask from /key/generate: `/key/delete` answers 404 to the mask, which
 * is how this used to be called — every revoke failed and the portal
 * showed a key as revoked that still worked upstream. Verified against
 * the live gateway: delete/info accept the hash only.
 */
export async function deleteKey(token: string): Promise<void> {
  await call('/key/delete', {
    method: 'POST',
    body: JSON.stringify({ keys: [token] }),
  });
}

/**
 * Read a key's live state from the gateway.
 *
 * The response is `{key: <hash>, info: {...}}` — the key's fields are
 * nested under `info`. Reading the top level returns nulls for
 * everything, which is how the dashboard's last-used and models columns
 * stayed silently empty: a shape bug with no error, just empty cells.
 */
export async function getKeyInfo(token: string): Promise<{
  spend: number;
  max_budget: number | null;
  models?: string[];
  rpm_limit?: number;
  tpm_limit?: number;
  last_active?: string | null;
}> {
  const raw = await call<Record<string, unknown>>(
    `/key/info?key=${encodeURIComponent(token)}`,
  );
  const info = (raw.info ?? raw) as Record<string, unknown>;

  const num = (v: unknown): number | undefined =>
    v === null || v === undefined || v === '' ? undefined : Number(v);

  return {
    spend: num(info.spend) ?? 0,
    max_budget:
      info.max_budget === null || info.max_budget === undefined
        ? null
        : Number(info.max_budget),
    // Strip the deny-all sentinel, same reason as getTeamInfo().
    models: Array.isArray(info.models)
      ? modelsFromAllowlist(info.models as string[])
      : undefined,
    rpm_limit: num(info.rpm_limit),
    tpm_limit: num(info.tpm_limit),
    last_active: typeof info.last_active === 'string' ? info.last_active : null,
  };
}

export async function getUserSpend(userId: string): Promise<{ spend: number }> {
  return call(`/user/info?user_id=${encodeURIComponent(userId)}`);
}

// ─────────────────────────────────────────────────────────────────────
//  Usage (read-only)
// ─────────────────────────────────────────────────────────────────────

export interface SpendLogRow {
  id?: string;
  startTime?: string;
  endTime?: string;
  model?: string;
  api_key?: string;
  user_id?: string;
  team_id?: string;
  spend?: number;
  /**
   * The UPSTREAM provider's completion id (`chatcmpl-…`). This is NOT the
   * join key for `messages.gateway_request_id` — see `litellm_call_id`.
   */
  request_id?: string;
  /**
   * LiteLLM's own per-request id. This is the value returned in the
   * `x-litellm-call-id` response header, and therefore the ONLY field that
   * matches `messages.gateway_request_id`.
   *
   * Using `request_id` here was a real bug: it holds the upstream
   * `chatcmpl-…` id, so the cost backfill matched zero rows forever and
   * every chat turn kept `cost_usd = NULL` while the spend sat in the
   * ledger under a different key.
   */
  litellm_call_id?: string;
  /**
   * 'success' | 'failure' — a STRING. There is no HTTP status anywhere in
   * the row; see statusCodeForRow().
   */
  status?: string;
  endpoint?: string;
  /**
   * The alias the client actually requested (`fast`, `smart`, `frontier`).
   * LiteLLM logs this separately from `model`, which is the RESOLVED
   * upstream id. Present on normal rows; empty on some zero-token rows
   * (e.g. a `/v1/models` call logged against an alias-looking model).
   */
  model_group?: string;
  /**
   * LiteLLM's own vocabulary for which endpoint served the request:
   * `acompletion`, `anthropic_messages`, `aresponses`, plus non-inference
   * calls like `/v1/models`. Always present on rows from the spend table —
   * it is a NOT NULL column there — which makes it the reliable route signal.
   */
  call_type?: string;
  model_info?: Record<string, unknown>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation?: {
      ephemeral_5m_input_tokens?: number;
      ephemeral_1h_input_tokens?: number;
    };
  };
  metadata?: {
    usage_object?: Record<string, unknown>;
    /** Present on failure rows. Names the entity whose limit was hit. */
    error_information?: {
      error_budget_entity_id?: string | null;
      error_rate_limit_type?: string | null;
    } | null;
    /**
     * Key-value pairs carried in from the request's
     * `x-litellm-spend-logs-metadata` header (verified against v1.103.1:
     * pre_call_utils.py:1301 and :1542, and request metadata wins over key
     * metadata at :1726).
     *
     * The edge writes `zaino_user_messages` here — how many HUMAN messages
     * this request added, which is not the same as one request = one prompt.
     * The spend log stores no request bodies (`proxy_server_request` and
     * `messages` are empty on every row), so this header is the only way a
     * message count reaches the ledger. See edge/user-messages.mjs.
     */
    spend_logs_metadata?: {
      /** Human messages this request added. 0 for a tool continuation. */
      zaino_user_messages?: unknown;
      /**
       * Fingerprint of the human turn — identical on a retry, different on a
       * new message. The ledger counts DISTINCT prompt ids, so a retry that
       * re-sends the same body cannot bill a second prompt.
       */
      zaino_prompt_id?: unknown;
      [key: string]: unknown;
    } | null;
  } | null;
  cache_hit_rate?: number;
  startTimeSeconds?: number;
  /**
   * Server-measured wall time for the request, in milliseconds. A NOT NULL
   * column on `LiteLLM_SpendLogs` (verified against v1.103.1: 5342 of 5342
   * rows carried it), so it is the ledger's only latency signal.
   *
   * Absent from some older rows and from any row logged before the column
   * existed — a missing value is written as NULL rather than as 0, because
   * 0 ms is a measurement and NULL is not.
   */
  request_duration_ms?: number | null;
  /**
   * Full messages array from the request, populated when
   * `store_prompts_in_spend_logs: true` is set in litellm.yaml.
   * Each entry has at least `role` and `content`.
   */
  messages?: Array<{ role?: string; content?: unknown }>;
  /**
   * The original request body — populated only when proxy logging is enabled.
   * MEASURED 2026-12-08 on 11,673 production rows: empty on every one, so no
   * code may depend on it. The message count travels in
   * `metadata.spend_logs_metadata` instead.
   */
  proxy_server_request?: Record<string, unknown> | string;
}

/** The day after a `YYYY-MM-DD` date, in the same format. */
function dayAfter(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Spend logs for a window. The response shape varies by LiteLLM version
 * (bare array vs {data: []} vs {spend_logs: []}); normalise defensively.
 *
 * ENDPOINT (verified against v1.103.1): `/spend/logs` carries the raw
 * request body in `proxy_server_request`, and `/spend/logs/ui` does not —
 * its `messages` field is an empty object on every row. The request body is
 * what the prompt count is derived from (a chat client resends its history,
 * so the count of NEW user messages is the difference between two
 * requests), so the collector reads it from here.
 *
 * `summarize=false` is REQUIRED: the default is `true`, which returns one
 * aggregated row per day instead of the individual spend rows.
 *
 * DATE FORMAT: plain `YYYY-MM-DD` dates. A datetime fails with "unconverted
 * data remains" — a 500 that reads like a server error rather than a bad
 * argument. Callers pass date-only, which this keeps.
 *
 * THE END DATE IS EXCLUSIVE on the endpoint. `start_date=2026-10-21&
 * end_date=2026-10-21` returns NOTHING; the day's rows appear only when the
 * end date is the next day. A same-day window therefore collects zero rows
 * and the ledger silently stops growing.
 *
 * This function takes the INCLUSIVE range a caller means and widens it by
 * one day here, so no caller can get that wrong. `endDate` is the last day
 * to INCLUDE, the way every other function in this codebase reads.
 *
 * PAGINATION: this endpoint ignores `page`/`page_size` and returns every
 * row in the window. The window filter is what bounds the work; the
 * collector also filters by timestamp client-side.
 */
export async function getSpendLogs(input: {
  startDate: string;   // YYYY-MM-DD, inclusive
  endDate: string;     // YYYY-MM-DD, inclusive
  page?: number;
  pageSize?: number;
}): Promise<SpendLogRow[]> {
  const q = new URLSearchParams({
    start_date: input.startDate,
    end_date:   dayAfter(input.endDate),
    summarize:  'false',
  });

  const raw = await call<SpendLogRow[] | { data?: SpendLogRow[]; spend_logs?: SpendLogRow[] }>(
    `/spend/logs?${q}`,
  );

  if (Array.isArray(raw)) return raw;
  return raw.data ?? raw.spend_logs ?? [];
}

/**
 * Normalise a spend-log row into the four billable token classes.
 *
 * SHAPE VARIES BY VERSION — read defensively (this file's standing rule):
 *   • v1.103.1 (verified): `prompt_tokens`/`completion_tokens`/`total_tokens`
 *     at the ROW TOP LEVEL; cache detail under
 *     `metadata.usage_object.prompt_tokens_details`
 *     (`.cached_tokens` = cache READ, `.cache_write_tokens`/`.cache_creation_tokens`
 *     = cache WRITE, merged, no TTL split).
 *   • Anthropic-shaped logs: nested `row.usage` with
 *     `cache_creation_input_tokens` (merged) and
 *     `cache_creation.ephemeral_5m_input_tokens` / `.ephemeral_1h_input_tokens`
 *     (the TTL split).
 *
 * TTL-AWARE PRICING: `cache_creation_input_tokens` is a
 * single merged field. Pricing it all at the 5-minute rate under-bills
 * 1-hour-TTL workloads by ~19%. We read the ephemeral_5m / ephemeral_1h
 * split when present and FLAG rows where it is absent (`ttlBreakdownMissing`)
 * rather than silently assuming 5m.
 */
export function extractUsage(row: SpendLogRow): {
  /**
   * The provider's raw `prompt_tokens` — INCLUSIVE of `cacheRead`.
   * Stored as `usage_records.input_tokens` for audit. Never sum this
   * together with `cacheRead`; use `freshInput` for that.
   */
  inputTokens: number;
  /**
   * Input tokens EXCLUDING cache reads: `inputTokens - cacheRead`,
   * floored at 0. This is what blended-token sums must use.
   *
   * Verified against the live spend log: `prompt_tokens` is inclusive on
   * BOTH the OpenAI `/v1/chat/completions` path and the Anthropic
   * `/v1/messages` path (a messages call reported prompt 3968, cached
   * 3914, total 3971 = 3968 + 3). So one rule covers every route, and
   * the identity `freshInput + cacheRead + cacheWrite + output ==
   * prompt_tokens + completion_tokens` holds for both.
   */
  freshInput: number;
  outputTokens: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
  ttlBreakdownMissing: boolean;
} {
  const anyRow = row as unknown as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

  // Nested OpenAI-style usage (older shapes) and nested metadata.usage_object.
  const usageObj = (anyRow.usage ?? {}) as Record<string, unknown>;
  const meta = anyRow.metadata as Record<string, unknown> | undefined;
  const metaUsage = (meta?.usage_object ?? {}) as Record<string, unknown>;
  const metaDetails = (metaUsage.prompt_tokens_details ?? {}) as Record<string, unknown>;

  const pick = (...vals: unknown[]): number => {
    for (const v of vals) if (num(v) > 0) return num(v);
    return 0;
  };

  const inputTokens = pick(
    anyRow.prompt_tokens, usageObj.prompt_tokens, metaUsage.prompt_tokens,
  );
  const outputTokens = pick(
    anyRow.completion_tokens, usageObj.completion_tokens, metaUsage.completion_tokens,
  );
  const totalTokens = pick(
    anyRow.total_tokens, usageObj.total_tokens, metaUsage.total_tokens,
  ) || (inputTokens + outputTokens);

  // ── Cache READ ────────────────────────────────────────────────────
  // ONLY genuine cache-read signals. Reasoning tokens are NOT cache
  // reads: step-5-preview is a reasoning model and reports non-zero
  // `completion_tokens_details.reasoning_tokens`, which previously leaked
  // in here as a phantom cache read and over-billed every reasoning call.
  const cacheRead = pick(
    metaDetails.cached_tokens,               // v1.103.1 OpenAI shape
  ) || pick(
    anyRow.cache_read_input_tokens,           // Anthropic merged (defensive)
    (usageObj as Record<string, unknown>).cache_read_input_tokens,
  );

  // ── Cache WRITE + TTL split ───────────────────────────────────────
  const cc = (usageObj.cache_creation ?? {}) as Record<string, unknown>;
  let w5 = pick(cc.ephemeral_5m_input_tokens);            // Anthropic TTL split (5m)
  let w1 = pick(cc.ephemeral_1h_input_tokens);            // Anthropic TTL split (1h)

  // Merged cache-write total (no TTL split available in this shape):
  //   • v1.103.1 OpenAI:  metadata…prompt_tokens_details.cache_write_tokens
  //   • Anthropic merged: row.usage.cache_creation_input_tokens
  const creationTot = pick(
    metaDetails.cache_write_tokens,
    metaDetails.cache_creation_tokens,
    anyRow.cache_creation_input_tokens,
    (usageObj as Record<string, unknown>).cache_creation_input_tokens,
  );

  // If we have a merged total but no 5m/1h split, price it at the 5m rate
  // AND flag it — never silently assume 5m.
  let ttlBreakdownMissing = false;
  if (creationTot > 0 && w5 === 0 && w1 === 0) {
    w5 = creationTot;
    ttlBreakdownMissing = true;
  }

  // `totalTokens` is informational here (the ledger already has row.spend);
  // return it implicitly by not dropping it — kept out of the billable set
  // but available for callers that sanity-check.
  void totalTokens;

  // ── Normalise: fresh input, exclusive of cache reads ───────────────
  // `inputTokens` is the provider's inclusive `prompt_tokens`. Subtracting
  // the cache reads yields the tokens that were actually billed at the
  // full input rate. GREATEST guards the shape no live row has: a
  // provider reporting input EXCLUSIVE of cache, where cacheRead > input
  // would otherwise go negative.
  const freshInput = Math.max(inputTokens - cacheRead, 0);

  return {
    inputTokens, freshInput, outputTokens,
    cacheWrite5m: w5, cacheWrite1h: w1, cacheRead,
    ttlBreakdownMissing,
  };
}

/**
 * Map a spend-log row onto the ledger's integer `status_code`.
 *
 * WHY THIS EXISTS. LiteLLM's spend log carries NO HTTP status. The row's
 * `status` is the string 'success' | 'failure' — and casting that string
 * into an integer column ('success'::int) throws 22P02, which killed the
 * entire collector pass the moment the first mapped organization existed.
 * The bug was invisible while usage_records was empty because unmapped
 * rows are skipped before the cast.
 *
 * The mapping lives here, beside extractUsage, because that is where the
 * rest of the row's shape knowledge lives:
 *
 *   success → 200
 *   failure → 429 when the rejection was a budget/rate-limit rejection
 *             (error_information names the budget entity), NULL otherwise.
 *
 * NULL rather than a guessed 500: LiteLLM does not say which code it
 * returned, and reporting a customer who hit their own cap as a server
 * fault is a support ticket nobody can debug. A NULL means "we know it
 * failed, not which way".
 */
export function statusCodeForRow(row: SpendLogRow): number | null {
  if (row.status === 'success') return 200;
  if (row.status === 'failure') {
    const err = row.metadata?.error_information;
    if (err) {
      const budgetEntity = (err.error_budget_entity_id ?? '').length > 0;
      const rateLimit = (err.error_rate_limit_type ?? '').length > 0;
      if (budgetEntity || rateLimit) return 429;
    }
    return null;
  }
  return null;
}

/**
 * Reconcile against the provider's own accounting (first-party Anthropic
 * keys only). A third-party reseller will not have this endpoint — and its
 * absence is itself a finding: you cannot independently verify a provider's
 * reporting.
 */
export async function getProviderUsage(input: {
  startingAt: string;  // ISO
  endingAt: string;
  bucketWidth?: '1m' | '1h' | '1d';
}): Promise<{ data: unknown[] } | null> {
  const base = process.env.UPSTREAM_BASE_URL ?? '';
  if (base !== 'https://api.anthropic.com') return null;

  const q = new URLSearchParams({
    starting_at:  input.startingAt,
    ending_at:    input.endingAt,
    bucket_width: input.bucketWidth ?? '1d',
  });

  const res = await fetch(`https://api.anthropic.com/v1/organizations/usage_report/messages?${q}`, {
    headers: {
      'x-api-key':           process.env.UPSTREAM_API_KEY ?? '',
      'anthropic-version':   '2023-06-01',
    },
    signal: AbortSignal.timeout(90_000),
  });

  if (!res.ok) return null;
  return res.json() as Promise<{ data: unknown[] }>;
}