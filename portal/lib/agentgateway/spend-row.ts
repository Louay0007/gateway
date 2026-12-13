/**
 * The synthesized spend-log row shape + usage extraction.
 *
 * request-logs.ts `getSpendLogs` maps each agentgateway `request_logs`
 * row onto this shape so the proof/backfill scripts (and
 * cache-accounting tests) keep working unchanged. The production
 * collector does NOT use this path — it maps request_logs directly
 * (lib/jobs/collect-usage.ts) — but the token-class rules below are the
 * same ones it applies: provider input is cache-inclusive, fresh input
 * excludes cache reads AND writes, and a merged cache-write count with
 * no TTL split is priced at 5m AND flagged, never silently assumed.
 */

export interface SpendLogRow {
  id?: string;
  startTime?: string;
  endTime?: string;
  model?: string;
  api_key?: string;
  user_id?: string;
  team_id?: string;
  spend?: number;
  request_id?: string;
  litellm_call_id?: string;
  status?: string;
  endpoint?: string;
  model_group?: string;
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
    error_information?: {
      error_budget_entity_id?: string | null;
      error_rate_limit_type?: string | null;
    } | null;
    spend_logs_metadata?: {
      zaino_user_messages?: unknown;
      zaino_prompt_id?: unknown;
      [key: string]: unknown;
    } | null;
  } | null;
  cache_hit_rate?: number;
  startTimeSeconds?: number;
  request_duration_ms?: number | null;
  messages?: Array<{ role?: string; content?: unknown }>;
  proxy_server_request?: Record<string, unknown> | string;
}

export function extractUsage(row: SpendLogRow): {
  inputTokens: number;
  freshInput: number;
  outputTokens: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
  ttlBreakdownMissing: boolean;
} {
  const anyRow = row as unknown as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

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

  const cacheRead = pick(
    metaDetails.cached_tokens,
  ) || pick(
    anyRow.cache_read_input_tokens,
    (usageObj as Record<string, unknown>).cache_read_input_tokens,
  );

  const cc = (usageObj.cache_creation ?? {}) as Record<string, unknown>;
  let w5 = pick(cc.ephemeral_5m_input_tokens);
  let w1 = pick(cc.ephemeral_1h_input_tokens);

  const creationTot = pick(
    metaDetails.cache_write_tokens,
    metaDetails.cache_creation_tokens,
    anyRow.cache_creation_input_tokens,
    (usageObj as Record<string, unknown>).cache_creation_input_tokens,
  );

  let ttlBreakdownMissing = false;
  if (creationTot > 0 && w5 === 0 && w1 === 0) {
    w5 = creationTot;
    ttlBreakdownMissing = true;
  }

  // Fresh input excludes BOTH cache classes. (The pre-migration version
  // subtracted only cache reads because LiteLLM's prompt_tokens excluded
  // cache writes; agentgateway's input column includes them — verified
  // against the binary: messages input 16 = 10 fresh + 4 read + 2 write.)
  const freshInput = Math.max(inputTokens - cacheRead - creationTot, 0);

  return {
    inputTokens, freshInput, outputTokens,
    cacheWrite5m: w5, cacheWrite1h: w1, cacheRead,
    ttlBreakdownMissing,
  };
}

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
