/**
 * Usage collector — agentgateway request_logs → portal.usage_records
 *
 * Replaces the LiteLLM spend-log poller. agentgateway writes one
 * `request_logs` row per LLM request into its log database; this job
 * reads a window with SQL (lib/agentgateway/request-logs.ts) and writes
 * the ledger with the same idempotency rule as before:
 *
 *   dedupe_hash = sha256("agw:<request_logs.id>") + ON CONFLICT DO NOTHING
 *
 * so a replayed window can never double-bill. Upstream cost is
 * RECOMPUTED from prices/models.yaml (the single price source the
 * portal already reconciles) rather than trusting the gateway's catalog
 * cost column, which is NULL whenever the catalog misses a model.
 *
 * TTL split: agentgateway stores ONE merged cache-creation count, so
 * writes price at the 5m rate and the row is flagged (ttlMissing) —
 * the same posture extractUsage took for merged-only LiteLLM rows.
 */

import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { log } from '@/lib/log';
import {
  fetchRequestLogsWindow,
  mapRequestLogRow,
  freshInputOf,
  routeForPath,
  type NormalizedLog,
} from '@/lib/agentgateway/request-logs';
import { priceUsage, resolvePrice, loadPriceTable, type PriceTable } from '@/lib/pricing';
import { loadAliasMap, toAlias, promptCountForSpendRow, UNKNOWN_ALIAS, type AliasMap } from '@/lib/pricing/alias';

const PRICE_VERSION = '2026-10-15';   // bump when prices/models.yaml changes

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function dedupeHash(id: string): string {
  return createHash('sha256').update(`agw:${id}`).digest('hex');
}

function attrString(attrs: Record<string, unknown>, key: string): string | null {
  const v = attrs[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export interface CollectResult {
  scanned: number;
  inserted: number;
  skippedDuplicates: number;
  unmapped: number;
  ttlMissing: number;
  /** Requested models with no alias entry. Should be empty. */
  unmappedModels: string[];
  /**
   * Chat messages whose token/cost backfill threw. Not fatal — the ledger
   * row is written either way — but a non-zero count means the join stopped
   * lining up and chat spend is silently invisible.
   */
  chatBackfillFailed: number;
  window: { start: string; end: string };
}

export async function collectUsage(opts?: {
  lookbackMinutes?: number;
}): Promise<CollectResult> {
  const lookback = opts?.lookbackMinutes ?? 15;

  // Overlap the window. Rows can land slightly after the request completes,
  // so a strict "since last run" boundary silently loses the tail.
  const now = new Date();
  const from = new Date(now.getTime() - lookback * 60_000);

  const prices: PriceTable = await loadPriceTable();
  const aliasMap: AliasMap = await loadAliasMap();

  const result: CollectResult = {
    scanned: 0, inserted: 0, skippedDuplicates: 0,
    unmapped: 0, ttlMissing: 0, unmappedModels: [], chatBackfillFailed: 0,
    window: { start: from.toISOString(), end: now.toISOString() },
  };

  const rows = await fetchRequestLogsWindow(from.toISOString(), now.toISOString());
  const orgCache = new Map<string, string | null>();
  // One org's multiplier is the same for every row in the run; re-reading it
  // per row made the collector's cost grow with traffic, not with orgs.
  const multiplierCache = new Map<string, number>();

  for (const row of rows) {
    result.scanned++;
    const n = mapRequestLogRow(row);
    const attrs = n.attributes;

    // Resolve the alias the LEDGER stores: the client-requested model
    // (CEL zaino_alias), normalized through the registry. claude-* twins
    // collapse to their tier here, as before.
    const alias = toAlias(aliasMap, n.requestedModel);
    if (alias === UNKNOWN_ALIAS && n.requestedModel) {
      result.unmappedModels.push(n.requestedModel);
    }

    const route = routeForPath(n.path);

    // Org: mint-time metadata first (written by lib/agentgateway/client),
    // then the key-hash join as backstop for hand-seeded keys.
    let orgId = await orgIdForLog(n, orgCache);
    let apiKeyId: string | null = null;
    const keyHash = attrString(attrs, 'zaino_key_hash');
    if (!orgId && keyHash) {
      const found = await db.execute(sql`
        SELECT id, organization_id FROM api_keys WHERE key_hash = ${keyHash} LIMIT 1
      `) as unknown as { id: string; organization_id: string }[];
      if (found[0]) {
        apiKeyId = found[0].id;
        orgId = found[0].organization_id;
      }
    }
    if (!orgId) { result.unmapped++; continue; }   // not ours; ignore

    if (!apiKeyId && keyHash) {
      const found = await db.execute(sql`
        SELECT id FROM api_keys
         WHERE organization_id = ${orgId}::uuid AND key_hash = ${keyHash}
         LIMIT 1
      `) as unknown as { id: string }[];
      apiKeyId = found[0]?.id ?? null;
    }
    // Direct metadata join when a key was minted with its row id present.
    const metaKeyId = attrString(attrs, 'zaino_key_id');
    if (!apiKeyId && metaKeyId && UUID_RE.test(metaKeyId)) {
      apiKeyId = metaKeyId;
    }

    const freshInput = freshInputOf(n);
    if (n.ttlBreakdownMissing) result.ttlMissing++;

    // Upstream cost recomputed from the one price table. The gateway's
    // catalog cost column is a fallback only (it is NULL on catalog miss,
    // which must never read as free).
    const price = resolvePrice(prices, n.responseModel ?? alias);
    const upstream = price
      ? priceUsage(
          {
            inputTokens: freshInput,
            outputTokens: n.outputTokens,
            cacheWrite5m: n.cacheWriteTokens,
            cacheWrite1h: 0,
            cacheRead: n.cacheReadTokens,
          },
          price,
        ).total
      : (n.catalogCostUsd ?? 0);

    const cachedMultiplier = multiplierCache.get(orgId);
    const multiplierBps =
      cachedMultiplier ??
      (await multiplierForOrg(orgId)).multiplierBps;
    multiplierCache.set(orgId, multiplierBps);
    const customer = upstream * (multiplierBps / 10_000);

    // Member attribution: the pinned identity in metadata. A portal user
    // uuid resolves directly (membership-checked); anything else (the
    // org-{slug} fallback pin, `assistant`) resolves through
    // organization_members.litellm_user_id as before.
    let memberUserId: string | null = null;
    const pinnedUser = attrString(attrs, 'zaino_user_id');
    if (pinnedUser && UUID_RE.test(pinnedUser)) {
      const found = await db.execute(sql`
        SELECT user_id FROM organization_members
         WHERE organization_id = ${orgId}::uuid AND user_id = ${pinnedUser}::uuid
         LIMIT 1
      `) as unknown as { user_id: string }[];
      memberUserId = found[0]?.user_id ?? null;
    } else if (pinnedUser) {
      const found = await db.execute(sql`
        SELECT u.id
          FROM organization_members m
          JOIN users u ON u.id = m.user_id
         WHERE m.organization_id = ${orgId}::uuid
           AND m.litellm_user_id = ${pinnedUser}
         LIMIT 1
      `) as unknown as { id: string }[];
      memberUserId = found[0]?.id ?? null;
    }

    // Prompt counting: measured count when the request carried one
    // (portal chat headers), else 1 per successful inference request.
    // The WALL counts DISTINCT prompt_id (see allowed-models), so the
    // count column is reporting; prompt_id is the enforcement identity.
    const statusCode = n.statusCode;
    const promptCount = promptCountForSpendRow(route, statusCode, {
      zaino_user_messages: attrs.zaino_user_messages ?? null,
    });
    const promptId = attrString(attrs, 'zaino_prompt_id');

    const inserted = await db.execute(sql`
      INSERT INTO usage_records (
        organization_id, api_key_id, member_user_id, occurred_at, billing_period,
        model, route, upstream_key_hash,
        input_tokens, fresh_input_tokens, output_tokens,
        cache_write_5m_tokens, cache_write_1h_tokens, cache_read_tokens,
        latency_ms, status_code,
        cost_upstream_usd, cost_customer_usd,
        price_table_version, prompt_count, prompt_id, dedupe_hash, gateway_request_id
      )
      SELECT
        ${orgId}::uuid,
        ${apiKeyId}::uuid,
        ${memberUserId}::uuid,
        ${n.startedAt}::timestamptz,
        date_trunc('month', ${n.startedAt}::timestamptz)::date,
        ${alias},
        ${route},
        ${keyHash},
        ${n.inputTokens}, ${freshInput}, ${n.outputTokens},
        ${n.cacheWriteTokens}, 0, ${n.cacheReadTokens},
        ${n.latencyMs},
        ${statusCode},
        ${upstream}, ${customer},
        ${PRICE_VERSION},
        ${promptCount},
        ${promptId},
        ${dedupeHash(n.id)},
        ${n.id}
      ON CONFLICT (dedupe_hash) DO NOTHING
      RETURNING id
    `);

    if (inserted.length > 0) result.inserted++;
    else result.skippedDuplicates++;

    // ── Give the chat bubble its own numbers.
    //
    // agentgateway sends NO request-id response header (verified live),
    // so the old `x-litellm-call-id` join cannot work. The join that does
    // work is the prompt identity: portal chat stamps every turn with
    // x-zaino-prompt-id = the user message's row id (lib/chat/gateway.ts),
    // CEL copies it into attributes, and the assistant row is the next
    // assistant message in that conversation. Fresh-insert only, guarded
    // by cost_usd IS NULL exactly as before.
    if (inserted.length > 0 && promptId && UUID_RE.test(promptId)) {
      await backfillChatMessage(promptId, freshInput, n.outputTokens, customer, n.cacheReadTokens)
        .catch((e: unknown) => {
          result.chatBackfillFailed++;
          log.warn('usage: could not backfill chat message cost', {
            promptId,
            error: e instanceof Error ? e.message : String(e),
          });
        });
    }
  }

  return result;
}

/** Org for one log row: mint-time metadata, verified against organizations. */
async function orgIdForLog(n: NormalizedLog, cache: Map<string, string | null>): Promise<string | null> {
  const raw = attrString(n.attributes, 'zaino_org_id');
  if (!raw || !UUID_RE.test(raw)) return null;
  const hit = cache.get(raw);
  if (hit !== undefined) return hit;
  const found = await db.execute(sql`
    SELECT id FROM organizations WHERE id = ${raw}::uuid LIMIT 1
  `) as unknown as { id: string }[];
  const orgId = found[0]?.id ?? null;
  cache.set(raw, orgId);
  return orgId;
}

async function backfillChatMessage(
  userMessageId: string,
  freshInput: number,
  outputTokens: number,
  customerCost: number,
  cacheReadTokens: number,
): Promise<void> {
  await db.execute(sql`
    UPDATE messages
       SET input_tokens  = ${freshInput},
           output_tokens = ${outputTokens},
           cost_usd      = ${customerCost},
           meta          = CASE
             WHEN ${cacheReadTokens} > 0
               THEN COALESCE(meta, '{}'::jsonb)
                    || jsonb_build_object('cachedTokens', ${cacheReadTokens}::int)
             ELSE meta
           END
     WHERE id = (
       SELECT a.id
         FROM messages u
         JOIN messages a
           ON a.conversation_id = u.conversation_id
          AND a.role = 'assistant'
          AND a.created_at >= u.created_at
        WHERE u.id = ${userMessageId}::uuid
        ORDER BY a.created_at, a.id
        LIMIT 1
     )
       AND cost_usd IS NULL
  `);
}


/** Current plan multiplier for an org. Defaults to 1.0 if unknown. */
async function multiplierForOrg(orgId: string): Promise<{ multiplierBps: number }> {
  const [row] = await db.execute(sql`
    SELECT p.rate_multiplier_bps
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
     WHERE s.organization_id = ${orgId}::uuid
       AND s.status IN ('active','past_due','paused')
     LIMIT 1
  `) as unknown as { rate_multiplier_bps: number }[];

  return { multiplierBps: row?.rate_multiplier_bps ?? 10_000 };
}

/**
 * Rebuild `usage_periods` from the ledger.
 *
 * Always derived — never incrementally incremented. An increment that runs
 * twice silently doubles a customer's bill, and you cannot tell from the
 * dashboard which number is wrong.
 *
 * Rebuilt, never incremented: an increment run twice silently doubles a
 * bill.
 *
 * `input_tokens` HERE HOLDS FRESH INPUT (0028), not the provider's raw
 * `prompt_tokens`. That is deliberate: this table exists to accelerate
 * charts, and the chart it accelerates is the usage view, whose blended
 * total must match the quota wall. Storing raw inclusive input would make
 * `input_tokens + cache_read_tokens` — the obvious chart sum — inflate by
 * the cached portion again, in a second place. The raw value stays
 * available in `usage_records` for audit.
 *
 * Orgs with usage but NO live subscription are skipped. Their spend is
 * real and stays in `usage_records` — the source of truth — but a
 * rollup row is an attribution of that spend to a PLAN, and there is no
 * plan to attribute it to (a canceled account, or one that never
 * subscribed). Without the guard the subselects below return NULL and
 * the NOT NULL plan_id aborts the whole pass — one stale org would stop
 * every dashboard from updating.
 */
export async function rollupUsage(): Promise<void> {
  await db.execute(sql`
    INSERT INTO usage_periods (
      organization_id, billing_period, plan_id, rate_multiplier_bps,
      requests, prompts, input_tokens, output_tokens, cache_read_tokens,
      cost_upstream_usd, cost_customer_usd, updated_at
    )
    SELECT
      u.organization_id,
      u.billing_period,
      (SELECT plan_id FROM subscriptions
        WHERE organization_id = u.organization_id
          AND status IN ('trialing','active','past_due','paused')
        LIMIT 1),
      (SELECT rate_multiplier_bps FROM plans WHERE id = (
          SELECT plan_id FROM subscriptions
           WHERE organization_id = u.organization_id
             AND status IN ('trialing','active','past_due','paused')
           LIMIT 1)),
      COUNT(*),
      COALESCE(SUM(u.prompt_count), 0),
      SUM(COALESCE(u.fresh_input_tokens, u.input_tokens - LEAST(u.cache_read_tokens, u.input_tokens))),
      SUM(u.output_tokens),
      SUM(u.cache_read_tokens),
      SUM(u.cost_upstream_usd),
      SUM(u.cost_customer_usd),
      now()
    FROM usage_records u
    WHERE EXISTS (
      SELECT 1 FROM subscriptions s
       WHERE s.organization_id = u.organization_id
         AND s.status IN ('active','past_due','paused')
    )
    GROUP BY u.organization_id, u.billing_period
    ON CONFLICT (organization_id, billing_period) DO UPDATE SET
      requests            = EXCLUDED.requests,
      prompts             = EXCLUDED.prompts,
      input_tokens        = EXCLUDED.input_tokens,
      output_tokens       = EXCLUDED.output_tokens,
      cache_read_tokens   = EXCLUDED.cache_read_tokens,
      cost_upstream_usd   = EXCLUDED.cost_upstream_usd,
      cost_customer_usd   = EXCLUDED.cost_customer_usd,
      updated_at          = now()
  `);
}