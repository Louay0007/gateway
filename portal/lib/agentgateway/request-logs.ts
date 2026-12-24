/**
 * agentgateway request_logs — the spend ledger's source, read with SQL.
 *
 * This replaces LiteLLM's polled `/spend/logs` REST API. agentgateway
 * writes one row per LLM request into its log database (Postgres in
 * compose, sqlite in the binary smoke): token counts, cache counts,
 * TTFT/duration, http status, and the `attributes_json` blob our CEL
 * `database.add` block enriches (config/agentgateway/config.yaml:
 * zaino_alias / zaino_route / zaino_prompt_id / zaino_key_id /
 * zaino_org_id / zaino_user_id).
 *
 * Payloads stay OFF (`llm: metadata` default): no prompt/response text
 * is read here, ever — same privacy posture as the old
 * `store_prompts_in_spend_logs: false`.
 *
 * The connection is created lazily: this module is imported (through
 * client.ts) on request paths that never read logs, and a pool at import
 * time would tax every cold start.
 */

import postgres from 'postgres';

type Sql = ReturnType<typeof postgres>;

let cached: Sql | null = null;

export function logDb(): Sql {
  if (cached) return cached;
  const url =
    process.env.AGENTGATEWAY_LOG_DATABASE_URL ??
    deriveLogUrlFromPortal(process.env.DATABASE_URL ?? '');
  if (!url) {
    throw new Error(
      'AGENTGATEWAY_LOG_DATABASE_URL is not set (and DATABASE_URL has no portal db to derive from)',
    );
  }
  cached = postgres(url, { max: 4, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} });
  return cached;
}

/**
 * `.../portal` → `.../agentgateway_logs`, for dev laptops where only
 * DATABASE_URL is set. Compose always sets the explicit variable.
 */
function deriveLogUrlFromPortal(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.pathname = '/agentgateway_logs';
    return u.toString();
  } catch {
    return null;
  }
}

/** One row of `request_logs`, columns verified against v1.8.1 (see smoke). */
export interface RequestLogRow {
  id: string;
  started_at: string | Date;
  duration_ms: number | null;
  http_status: number | null;
  gen_ai_request_model: string | null;
  gen_ai_response_model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  /** Catalog-priced cost when the catalog priced the model; often NULL. */
  cost: number | null;
  cache_read_input_tokens: number | null;
  cache_creation_input_tokens: number | null;
  reasoning_tokens: number | null;
  time_to_first_token_ms: number | null;
  attributes_json: string | Record<string, unknown> | null;
}

export interface NormalizedLog {
  id: string;
  startedAt: string;
  statusCode: number | null;
  /** Client-requested model (alias) from CEL, else the request model. */
  requestedModel: string | null;
  responseModel: string | null;
  /** Raw request path (`/v1/chat/completions` …) for route derivation. */
  path: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** TTL split is not stored by agentgateway; see mapRequestLogRow. */
  ttlBreakdownMissing: boolean;
  latencyMs: number | null;
  ttftMs: number | null;
  catalogCostUsd: number | null;
  attributes: Record<string, unknown>;
}

function parseAttributes(raw: RequestLogRow['attributes_json']): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/**
 * postgres.js returns int8 columns as STRINGS (bigint), int4 as numbers —
 * agentgateway's token/duration columns are int8, so a typeof-number-only
 * coercion silently zeroes every count (caught live on the VPS: rows
 * landed with input_tokens=0). Accept both.
 */
const num = (v: unknown): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

/**
 * Pure mapper: one request_log row → normalized ledger inputs.
 *
 * Token semantics (verified against the v1.8.1 binary with the logging
 * upstream): `input_tokens` is cache-INCLUSIVE on both wire formats
 * (messages: fresh + cache_read + cache_creation; chat: prompt_tokens
 * as reported, cache_read a subset). Fresh input is therefore
 * `input - cache_read - cache_write`, floored at 0. The merged cache
 * write count carries no TTL split in agentgateway's log (the 1h/5m
 * split exists only in catalog pricing detail), so writes price at the
 * 5m rate and the row is flagged — same posture the old extractUsage
 * took for merged-only LiteLLM rows.
 */
export function mapRequestLogRow(row: RequestLogRow): NormalizedLog {
  const attributes = parseAttributes(row.attributes_json);
  const inputTokens = num(row.input_tokens);
  const cacheReadTokens = num(row.cache_read_input_tokens);
  const cacheWriteTokens = num(row.cache_creation_input_tokens);
  return {
    id: String(row.id),
    startedAt:
      row.started_at instanceof Date ? row.started_at.toISOString() : String(row.started_at),
    statusCode: typeof row.http_status === 'number' ? row.http_status : null,
    requestedModel:
      (typeof attributes.zaino_alias === 'string' && attributes.zaino_alias) ||
      row.gen_ai_request_model ||
      null,
    responseModel: row.gen_ai_response_model ?? row.gen_ai_request_model ?? null,
    path:
      // `zaino_route` is `request.path` as the gateway saw it WITHOUT the
      // query string (verified template: no `?beta=true`). Prefer it; fall
      // back to `http.path` for older rows, which `routeForPath` strips.
      (typeof attributes.zaino_route === 'string' && (attributes.zaino_route as string)) ||
      (typeof attributes['http.path'] === 'string' && (attributes['http.path'] as string)) ||
      null,
    inputTokens,
    outputTokens: num(row.output_tokens),
    cacheReadTokens,
    cacheWriteTokens,
    ttlBreakdownMissing: cacheWriteTokens > 0,
    latencyMs:
      row.duration_ms == null ? null : Math.max(0, Math.round(num(row.duration_ms))),
    ttftMs:
      row.time_to_first_token_ms == null ? null : Math.round(num(row.time_to_first_token_ms)),
    catalogCostUsd: typeof row.cost === 'number' && Number.isFinite(row.cost) ? row.cost : null,
    attributes,
  };
}

/** Fresh input from a normalized log: inclusive total minus both cache classes. */
export function freshInputOf(n: NormalizedLog): number {
  return Math.max(n.inputTokens - n.cacheReadTokens - n.cacheWriteTokens, 0);
}

export async function fetchRequestLogsWindow(fromIso: string, toIso: string): Promise<RequestLogRow[]> {
  const sql = logDb();
  const rows = await sql<RequestLogRow[]>`
    SELECT id, started_at, duration_ms, http_status,
           gen_ai_request_model, gen_ai_response_model,
           input_tokens, output_tokens, total_tokens, cost,
           cache_read_input_tokens, cache_creation_input_tokens,
           reasoning_tokens, time_to_first_token_ms, attributes_json
      FROM request_logs
     WHERE started_at >= ${fromIso}::timestamptz
       AND started_at <  ${toIso}::timestamptz
     ORDER BY started_at, id
  `;
  return rows;
}

/**
 * Compatibility shim for the proof/backfill scripts, which still speak
 * LiteLLM spend-log rows. Synthesizes the old shape from request_logs so
 * `scripts/verify-metering.ts` and friends keep working against the new
 * gateway. New code should use fetchRequestLogsWindow + mapRequestLogRow.
 */
export async function getSpendLogs(input: {
  startDate: string; // YYYY-MM-DD inclusive
  endDate: string; // YYYY-MM-DD inclusive
  page?: number;
  pageSize?: number;
}): Promise<Record<string, unknown>[]> {
  const to = new Date(`${input.endDate}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 1);
  const rows = await fetchRequestLogsWindow(`${input.startDate}T00:00:00Z`, to.toISOString());
  return rows.map((r) => {
    const n = mapRequestLogRow(r);
    const route = routeForPath(n.path);
    const callType =
      route === 'chat' ? 'acompletion'
      : route === 'messages' ? 'anthropic_messages'
      : route === 'responses' ? 'aresponses'
      : route === 'embed' ? 'aembedding'
      : route === 'rerank' ? 'arerank'
      : 'unknown';
    return {
      startTime: n.startedAt,
      model: n.responseModel ?? undefined,
      model_group: n.requestedModel ?? undefined,
      api_key: typeof n.attributes.zaino_key_hash === 'string' ? n.attributes.zaino_key_hash : undefined,
      user_id:
        typeof n.attributes.zaino_user_id === 'string' ? n.attributes.zaino_user_id : undefined,
      team_id:
        typeof n.attributes.zaino_org_id === 'string' ? n.attributes.zaino_org_id : undefined,
      spend: n.catalogCostUsd ?? 0,
      status: n.statusCode !== null && n.statusCode >= 200 && n.statusCode < 300 ? 'success' : 'failure',
      call_type: callType,
      endpoint: n.path ?? undefined,
      request_id:
        typeof n.attributes['gen_ai.response.id'] === 'string'
          ? (n.attributes['gen_ai.response.id'] as string)
          : undefined,
      litellm_call_id: n.id,
      request_duration_ms: n.latencyMs,
      prompt_tokens: n.inputTokens,
      completion_tokens: n.outputTokens,
      total_tokens: n.inputTokens + n.outputTokens,
      usage: {
        prompt_tokens: n.inputTokens,
        completion_tokens: n.outputTokens,
        cache_read_input_tokens: n.cacheReadTokens,
        cache_creation_input_tokens: n.cacheWriteTokens,
      },
      metadata: {
        spend_logs_metadata: {
          zaino_prompt_id: n.attributes.zaino_prompt_id ?? null,
          zaino_user_messages: n.attributes.zaino_user_messages ?? null,
        },
      },
    };
  });
}

/**
 * Ledger route for a request path. Mirrors lib/pricing/alias.ts
 * routeForCallType's canonical names; kept local to avoid a cycle
 * (alias.ts reads prices/, this module is read by client.ts).
 *
 * QUERY STRINGS ARE STRIPPED FIRST. Clients like Claude Code call
 * `/v1/messages?beta=true`; matching on the raw string sent every one of
 * those rows to `unknown`, which collapsed the route AND the prompt count
 * (`unknown` is not an inference route). Measured in production on
 * 2026-12-24: 866 `frontier|unknown` rows and 1,070 `unknown` rows overall,
 * all from paths carrying a query.
 */
export function routeForPath(path: string | null | undefined): string {
  const p = (path ?? '').trim().split(/[?#]/, 1)[0] ?? '';
  if (p.endsWith('/chat/completions')) return 'chat';
  // Token counting is NOT inference: its own label keeps it out of every
  // prompt count (isInferenceRoute only admits chat/messages/responses).
  if (p.endsWith('/messages/count_tokens')) return 'count_tokens';
  if (p.endsWith('/messages')) return 'messages';
  if (p.endsWith('/responses')) return 'responses';
  if (p.endsWith('/embeddings')) return 'embed';
  if (p.endsWith('/rerank')) return 'rerank';
  if (p.includes('/models')) return 'models';
  return 'unknown';
}
