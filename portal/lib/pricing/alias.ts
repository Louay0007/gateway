/**
 * Model → alias resolution.
 *
 * WHY. The customer-facing surface shows one name — `fast` — and never an
 * upstream model name. That is not cosmetic: a customer who learns
 * `nemotron-3.5-super-vl-120b-a12b` is on our `fast` tier can build against a
 * model we are free to swap tomorrow, and every later change becomes a
 * support conversation about breaking their integration.
 *
 * The mapping is declared in prices/models.yaml under `aliases:`, beside the
 * rates it travels with, rather than hardcoded here. That is deliberate — an
 * earlier hand-written map went stale the moment a model moved tiers, and the
 * failure was silent: the ledger wrote a resolved name into `usage_records`
 * and the dashboard faithfully rendered it.
 *
 * Reading from the price file also means this needs no new config mount:
 * `prices/` is already bind-mounted into both the portal and the jobs
 * container, while `config/` is not.
 */

import { readFile } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';

import { PRICE_FILE } from '@/lib/pricing/path';

/**
 * The aliases the gateway sells.
 *
 * Listing all three here is what makes a single `aliases:` registry entry
 * serve every tier. `toAlias` passes a value through unchanged when it is
 * already one of these, so the alias the client REQUESTED (`model_group`,
 * which `aliasForRow` prefers) survives end to end even though all three
 * resolve to one upstream model today. That is the mechanism — NOT three
 * rows in `prices/models.yaml`, which is a `model → alias` mapping and
 * cannot hold one key under three values.
 */
// The NAMES live in `alias-names.ts`, which has no filesystem dependency. This
// module reads `prices/models.yaml`, so anything importing it must stay on the
// server — a client component importing it fails the Turbopack build on
// `node:fs`. Re-exported here so existing server imports keep working.
// Imported for local use AND re-exported: a bare `export { … } from` does not
// bind the names in this module's scope, and `toAlias` below uses them.
import {
  TIER_ALIASES,
  INFERENCE_ALIASES,
  ALL_ALIASES,
  isInferenceAlias,
  isAlias,
  type TierAlias,
  type AnyAlias,
} from '@/lib/pricing/alias-names';
export { TIER_ALIASES, INFERENCE_ALIASES, ALL_ALIASES, isInferenceAlias, isAlias };
export type { TierAlias, InferenceAlias, AnyAlias } from '@/lib/pricing/alias-names';

/** model → alias, exactly as declared under `aliases:`. */
export type AliasMap = Record<string, string>;

/**
 * A value we are willing to display when it is NOT in the alias map.
 *
 * The alternative — rendering whatever arrived — is how an upstream model
 * name ends up on a customer's screen. An unmapped model means a deploy
 * forgot to register a model in `aliases:`, and this is what it looks like
 * instead. `verify-metering` and the pricing-consistency test both fail on an
 * unregistered model, so reaching this in practice means the row predates the
 * registry and has not been backfilled.
 */
export const UNKNOWN_ALIAS = 'unknown';

/**
 * Normalise whatever the gateway reported into a bare model name.
 *
 * The gateway is inconsistent about this and all three forms occur:
 *   `openai/space-bunny`       — provider-qualified (LiteLLM's own form)
 *   `space-bunny-free`         — what the UPSTREAM echoes back in its payload
 *   `space-bunny`              — bare
 */
export function bareModelName(model: string): string {
  const bare = model.includes('/') ? model.slice(model.lastIndexOf('/') + 1) : model;
  // Strip a trailing `-free` / `:free` the upstream appends to its own ids.
  return bare.replace(/-free$/, '').replace(/:free$/, '');
}

/**
 * Resolve a model to its alias.
 *
 * Longest-key-wins, so a model whose name is a prefix of another cannot
 * shadow it. Falls back to UNKNOWN_ALIAS rather than passing the raw name
 * through: leaking an upstream name is the one outcome this module exists to
 * prevent.
 */
export function toAlias(map: AliasMap, model: string | null | undefined): string {
  if (!model) return UNKNOWN_ALIAS;

  // An alias that reached us intact stays intact, so re-mapping an already
  // resolved value is idempotent.
  const trimmed = model.trim();
  if (ALL_ALIASES.includes(trimmed as AnyAlias)) return trimmed;

  // Claude Desktop's model picker sends `claude-fast`, `claude-smart`, …
  // Those are gateway routing names (config/litellm.yaml), not product tiers:
  // they must never reach usage_records.model or the DB CHECK. Strip the
  // prefix so the ledger still records the tier the customer actually used.
  // ponytail: the prefix is client-only forever — if `claude-*` ever becomes a
  // real fifth tier, this strip is the line to delete.
  const tier = bareModelName(trimmed).replace(/^claude-/, '');
  if (TIER_ALIASES.includes(tier as TierAlias)) return tier;

  const bare = bareModelName(trimmed);
  const exact = map[bare];
  if (exact) return exact;

  const key = Object.keys(map)
    .filter((k) => bare === k || bare.startsWith(`${k}-`) || bare.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  return key ? map[key]! : UNKNOWN_ALIAS;
}

/** Load the alias registry from the price file. */
export async function loadAliasMap(): Promise<AliasMap> {
  const raw = await readFile(PRICE_FILE, 'utf8');
  const parsed = parseYaml(raw) as { aliases?: AliasMap };
  return parsed.aliases ?? {};
}

/**
 * The customer-facing route for one spend row.
 *
 * The gateway log's `model` field says which MODEL served the request; it
 * says nothing about which WIRE FORMAT the client spoke. That signal is
 * `call_type`, LiteLLM's own vocabulary, and it is a NOT NULL column in the
 * spend table — which is why this reads it rather than guessing from the
 * model name or from the legacy `endpoint` field (absent on current rows,
 * hence the wall of `unknown` the dashboard used to show).
 */
const ROUTE_BY_CALL_TYPE: Record<string, string> = {
  acompletion: 'chat',
  anthropic_messages: 'messages',
  aresponses: 'responses',
  // Legacy / defensive: some LiteLLM versions log the OpenAI name.
  chat_completions: 'chat',
  // Inference aliases. Labels only: they are NOT in INFERENCE_ROUTES below,
  // so they never count as a `prompt` (one chat message) on the dashboard.
  aembedding: 'embed',
  embedding: 'embed',
  arerank: 'rerank',
  rerank: 'rerank',
};

/**
 * Canonical inference routes — one user message = one prompt.
 *
 * `chat` covers BOTH `acompletion` and legacy `chat_completions` rows:
 * they are the same wire format, and GROUP BY route must not split them.
 */
export const INFERENCE_ROUTES = ['chat', 'messages', 'responses'] as const;
export type InferenceRoute = (typeof INFERENCE_ROUTES)[number];

export function isInferenceRoute(route: string | null | undefined): boolean {
  const r = (route ?? '').trim();
  if ((INFERENCE_ROUTES as readonly string[]).includes(r)) return true;
  // Legacy rows written before canonicalization.
  return r === 'chat_completions';
}

/**
 * Prompt rule: 1 human message = 1 prompt, 0 otherwise.
 *
 * Failures never count — a 429, a rejected `__not_allowed__`, or a row
 * whose status is unknown (NULL) is 0. Only a 2xx counts: 200 for a
 * completed response, and 4xx/5xx/empty are never prompts. (The old rule
 * pinned `=== 200`; a 2xx response is the same fact and a future 201/206
 * must not silently drop the count.)
 *
 * `messages/count_tokens` must NOT count: it is an Anthropic token-counting
 * call, not an inference call. The ledger route for it is `count_tokens`,
 * so it is not an inference route and never reaches this branch; the guard
 * is kept here as a second belt for callers that pass the wire path raw.
 *
 * Idempotent by construction: depends only on this row, no per-key memory.
 */
export function promptCountForRow(
  route: string | null | undefined,
  statusCode: number | null | undefined,
): number {
  if (route === 'count_tokens') return 0;
  if (typeof statusCode !== 'number' || statusCode < 200 || statusCode >= 300) return 0;
  return isInferenceRoute(route) ? 1 : 0;
}

/**
 * Prompts used in a window, counting each human turn ONCE.
 *
 * `SUM(prompt_count)` double-counts a retry: the portal's image fallback
 * re-sends the same turn in the chat dialect, and every SDK retries on a
 * dropped connection. Measured on production 2026-12-08, 8.8% of rows were
 * identical rapid retries.
 *
 * So: count DISTINCT prompt ids (the edge fingerprints the human turn, and a
 * retry produces the identical fingerprint), then add the rows with NO id —
 * pre-0059 rows and traffic that bypasses the edge — so a missing id can never
 * make a plan read as unused.
 *
 * Two aggregates over the same window, not a correlated subquery: this runs in
 * the enforcement loop and must not scan per row.
 */
// Only SUCCESSFUL HUMAN turns count: 2xx on an inference route with
// `prompt_count > 0`. Failures never spend a prompt; a tool continuation
// (prompt_count = 0) and a non-inference call (models, count_tokens) are not
// human prompts even if they carry a prompt_id.
export const PROMPTS_USED_SQL = `
  COALESCE(COUNT(DISTINCT CASE WHEN u.prompt_count > 0 THEN u.prompt_id END), 0)
  + COALESCE(SUM(CASE WHEN u.prompt_id IS NULL AND u.prompt_count > 0 THEN u.prompt_count ELSE 0 END), 0)
`;

/**
 * Prompts used per organisation for a window, as `[{ organization_id, prompts }]`.
 *
 * A separate grouped query rather than an expression folded into the token
 * sum: `COUNT(DISTINCT ...)` and `SUM(...)` combine correctly only when the
 * grouping is exactly the org, and the existing usage query groups by MODEL
 * (one row per alias). Mixing them there would count each org's prompts once
 * per alias it used.
 */
export const PROMPTS_USED_BY_ORG_SQL = `
  SELECT u.organization_id AS organization_id,
         COALESCE(COUNT(DISTINCT CASE WHEN u.prompt_count > 0 THEN u.prompt_id END), 0)
         + COALESCE(SUM(CASE WHEN u.prompt_id IS NULL AND u.prompt_count > 0 THEN u.prompt_count ELSE 0 END), 0) AS prompts
    FROM usage_records u
   WHERE u.organization_id = :org_id
     AND u.occurred_at >= :window_start
     AND u.occurred_at <  :window_end
   GROUP BY u.organization_id
`;

/**
 * Prompts for a spend row: the measured human-message count for a successful
 * inference request, else the request rule above.
 *
 * FAILURES AND NON-INFERENCE ROUTES ARE ALWAYS 0. A prompt is a human message
 * that produced an answer: a 401, a 403, a 429, a 500 or a `/v1/models` call
 * carries no human text and must never consume quota, even when the client
 * sent the `zaino_user_messages` header. The old rule returned the measured
 * value unconditionally — measured on production 2026-12-24, 401/500/403
 * chat rows and every `/v1/models` row carried `prompt_count = 1`.
 *
 * THE MEASURED VALUE STILL WINS ON A 2xx INFERENCE ROW. An agent client
 * (Claude Code, Desktop, Codex, OpenCode) issues one request per tool round
 * trip, so one typed message becomes many requests; the client's count says
 * how many human messages that request carried. A measured `0` is honoured —
 * it means a tool continuation with no human text.
 *
 * THE FALLBACK STAYS for an absent or malformed value: rows written before the
 * header existed, or traffic that bypasses the edge, count 1 per successful
 * inference request.
 */
export function promptCountForSpendRow(
  route: string | null | undefined,
  statusCode: number | null | undefined,
  spendLogsMetadata: Record<string, unknown> | null | undefined,
): number {
  // Only a 2xx inference response can be a prompt. A failed request never
  // consumes quota, whatever the client said about its message count.
  const requestCount = promptCountForRow(route, statusCode);
  if (requestCount === 0) return 0;

  const raw = spendLogsMetadata?.zaino_user_messages;
  // Reject anything that is not a count. `Number(null)` and `Number('')` are
  // both 0, which would silently bill a missing value as "no messages" — the
  // opposite of the fail-generous rule this fallback exists for.
  if (typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')) {
    const measured = Number(raw);
    if (Number.isInteger(measured) && measured >= 0) return measured;
  }
  return requestCount;
}

export function routeForCallType(callType: string | null | undefined, endpoint?: string | null): string {
  const ct = (callType ?? '').trim();

  const mapped = ROUTE_BY_CALL_TYPE[ct];
  if (mapped) return mapped;

  // Non-inference calls (`/v1/models`, `/key/info`) still land in the ledger
  // as zero-cost rows. Label them with what they are rather than `unknown`:
  // a model-list call showing route `models` is truthful; showing `unknown`
  // reads as a broken import.
  if (ct) {
    const cleaned = ct.replace(/^\/+/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
    // `v1-models` still carries the version prefix customers never use.
    if (cleaned) return cleaned.replace(/^v1-/, '');
  }

  // Legacy rows that carried an endpoint keep it — but only if it is one of
  // the routes we actually sell, so a stale value cannot reintroduce noise.
  const ep = (endpoint ?? '').trim();
  if (ep === 'chat' || ep === 'chat_completions' || ep === 'messages' || ep === 'responses') {
    // Canonicalize legacy `chat_completions` → `chat` so one wire format is one route.
    if (ep === 'chat_completions') return 'chat';
    return ep;
  }

  return 'unknown';
}

/**
 * Resolve one spend row to the alias the ledger stores.
 *
 * `model_group` is preferred: it is the alias the client requested, logged
 * separately from the resolved upstream id in `model`. It is empty on some
 * zero-token rows, which is when the registry mapping of `model` takes over.
 * Either path returns an alias or `unknown` — never a raw upstream name.
 */
export function aliasForRow(
  map: AliasMap,
  row: { model?: string | null; model_group?: string | null },
): string {
  const group = (row.model_group ?? '').trim();
  if (group) {
    const resolved = toAlias(map, group);
    if (resolved !== UNKNOWN_ALIAS) return resolved;
  }
  return toAlias(map, row.model);
}
