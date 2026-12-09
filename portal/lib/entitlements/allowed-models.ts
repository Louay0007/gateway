/**
 * DB-backed quota wall — the single source of allowed models.
 *
 * Used by BOTH enforce_prompt_limits (5m) and sync (plan change +
 * hourly backstop) so they cannot disagree.
 *
 * THE WALL IS PROMPTS, AND ONLY PROMPTS (0061). A plan sells a number of
 * human messages — 500 on Pro, 1,000 on Max — counted DISTINCT on
 * `prompt_id` (0059) so a retry or a tool round trip cannot spend two. When
 * that count reaches the allowance every alias is withdrawn until the period
 * rolls; below it, every entitled alias is allowed.
 *
 * The token pool and the Tunis-day cap that used to gate this are RETIRED.
 * Token usage is still summed and returned for the dashboard and for cost
 * reporting, but it no longer decides anything: the customer bought prompts,
 * so prompts are the unit that can stop them.
 *
 * What this deliberately does NOT do: cut a pinned (pre-0061) subscription by
 * a prompt allowance it never agreed to. Those rows carry `promptLimit: null`
 * and run unrestricted until they renew onto the new ladder — their terms are
 * whatever 0060 pinned, and inventing a wall for them would be the
 * mid-period switch that migration exists to prevent.
 */
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  usageWindowForSubscription,
  BILLABLE_TOKEN_COLUMNS,
} from '@/lib/entitlements/quota';
import { effectForStatus, type Effect } from '@/lib/entitlements/policy';

/**
 * The pinned terms of a subscription, when they still cover `now`.
 *
 * Set by migration 0060 for every live subscription, so a paying customer
 * finishes the period on the plan they bought. `pinnedUntil` is their
 * `current_period_end`; once it passes this returns null and the live plan row
 * applies, which is how the renewal switch happens with no job and no flag.
 *
 * Deliberately tolerant of a malformed snapshot: an unreadable pin falls back
 * to the plan rather than cutting access, because the failure mode of "no
 * pin" is a customer on new terms, not a customer locked out.
 */
export interface GrandfatheredTerms {
  source?: string;
  tokenLimits?: Record<string, number>;
  dailyTokenCap?: number | string | null;
  models?: string[];
  maxKeys?: number;
  pinnedUntil?: string;
}

export function activeGrandfather(
  terms: GrandfatheredTerms | null | undefined,
  now: Date = new Date(),
): GrandfatheredTerms | null {
  if (!terms || typeof terms !== 'object') return null;
  const until = terms.pinnedUntil ? Date.parse(terms.pinnedUntil) : Number.NaN;
  if (!Number.isFinite(until)) return null;
  if (now.getTime() >= until) return null;
  if (!Array.isArray(terms.models) || terms.models.length === 0) return null;
  if (!terms.tokenLimits || Object.keys(terms.tokenLimits).length === 0) return null;
  return terms;
}

export interface AllowedModelsResult {
  effect: Effect;
  entitled: string[];
  allowed: string[];
  /** Raw blended tokens; the values SUM to the plan's shared pool (0039). */
  tokenLimits: Record<string, number>;
  /** Blended tokens used per alias in the window. 0023. */
  usedTokensBy: Record<string, number>;
  /** Human messages used, counted once each (0059). Null when no prompt wall. */
  promptsUsed: number | null;
  /** The plan's prompt allowance, or null for a pinned pre-0061 subscription. */
  promptLimit: number | null;
  period: { start: Date; end: Date } | null;
  planCode: string | null;
}

export async function getAllowedModels(
  organizationId: string,
): Promise<AllowedModelsResult> {
  const rows = (await db.execute(sql`
    SELECT s.status, s.current_period_start, s.current_period_end,
           s.daily_quota, s.grandfathered_terms,
           p.code AS plan_code, p.models,
           -- 0061 DROPS daily_token_cap, and the deploy runs migrations
           -- BEFORE the new code is up. Selecting the column by name would
           -- make every wall read fail against the migrated schema while the
           -- previous image is still serving — a total outage on the upgrade.
           -- Reading it out of to_jsonb(p) yields NULL instead of erroring,
           -- so this code works against BOTH schemas and the deploy is not
           -- ordered by luck.
           (to_jsonb(p)->>'daily_token_cap')::bigint AS daily_token_cap,
           COALESCE(p.token_limits, '{}'::jsonb) AS token_limits,
           COALESCE(p.prompt_limits, '{}'::jsonb) AS prompt_limits
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
     WHERE s.organization_id = ${organizationId}::uuid
     ORDER BY (s.status IN ('active','past_due','paused','trialing')) DESC,
              s.updated_at DESC
     LIMIT 1
  `)) as unknown as {
    status: string;
    current_period_start: string | null;
    current_period_end: string | null;
    daily_quota: boolean | null;
    plan_code: string;
    models: string[];
    token_limits: Record<string, number>;
    daily_token_cap: string | number | null;
    grandfathered_terms: GrandfatheredTerms | null;
    prompt_limits: Record<string, number>;
  }[];

  const row = rows[0];
  if (!row) {
    return {
      effect: 'cut',
      entitled: [],
      allowed: [],
      tokenLimits: {},
      usedTokensBy: {},
      promptsUsed: null,
      promptLimit: null,
      period: null,
      planCode: null,
    };
  }

  const effect = effectForStatus(row.status);
  // A paying customer finishes the period on the terms they bought (0060).
  // The snapshot wins while it covers now; after the period ends it is inert
  // and the plan row applies, which is how the switch happens without a job.
  const pinned = activeGrandfather(row.grandfathered_terms);
  const entitled: string[] = pinned?.models ?? (Array.isArray(row.models) ? row.models : []);
  // Token budgets. Missing = unlimited, enforced inside
  // computeTokenAllowedModels — NOT normalized to deny.
  const rawTokenLimits = (pinned?.tokenLimits ??
    (row as { token_limits?: unknown }).token_limits) as Record<string, number> | undefined;
  const tokenLimits: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawTokenLimits ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) tokenLimits[k] = v;
  }

  const windowInput = {
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    dailyQuota: row.daily_quota,
  };
  if (effect === 'cut') {
    const window = usageWindowForSubscription(windowInput);
    return {
      effect,
      entitled,
      allowed: [],
      tokenLimits: {},
      usedTokensBy: {},
      promptsUsed: null,
      promptLimit: null,
      period: window,
      planCode: row.plan_code,
    };
  }

  const window = usageWindowForSubscription(windowInput);

  const usedRows = (await db.execute(sql`
    SELECT u.model,
           COALESCE(SUM(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS tokens
      FROM usage_records u
     WHERE u.organization_id = ${organizationId}::uuid
       AND u.occurred_at >= ${window.start.toISOString()}::timestamptz
       AND u.occurred_at < ${window.end.toISOString()}::timestamptz
     GROUP BY u.model
  `)) as unknown as { model: string; tokens: string | number }[];

  const usedTokensBy: Record<string, number> = {};
  for (const r of usedRows) {
    usedTokensBy[r.model] = Number(r.tokens ?? 0);
  }

  // ── Prompt allowance (0061) ─────────────────────────────────────────
  //
  // The visible quota for a plan bought after 0061. A pinned (pre-0061)
  // subscription carries no prompt allowance, and must NOT be cut by one it
  // never agreed to — its terms are the token pool above.
  //
  // Counted DISTINCT on `prompt_id` so a retried request cannot bill a second
  // prompt (0059), plus the rows with no id via `prompt_count` so a missing id
  // never reads as "unused". `null` allowance = no prompt wall.
  const rawPromptLimit = pinned
    ? null
    : Number((row.prompt_limits as Record<string, unknown>)?.all ?? 0);
  const promptLimit =
    Number.isFinite(rawPromptLimit) && (rawPromptLimit as number) > 0
      ? (rawPromptLimit as number)
      : null;
  let promptsUsed = 0;
  if (promptLimit !== null) {
    const promptRows = (await db.execute(sql`
      SELECT COALESCE(COUNT(DISTINCT u.prompt_id), 0)
           + COALESCE(SUM(CASE WHEN u.prompt_id IS NULL THEN u.prompt_count ELSE 0 END), 0) AS prompts
        FROM usage_records u
       WHERE u.organization_id = ${organizationId}::uuid
         AND u.occurred_at >= ${window.start.toISOString()}::timestamptz
         AND u.occurred_at <  ${window.end.toISOString()}::timestamptz
    `)) as unknown as { prompts: string | number }[];
    promptsUsed = Number(promptRows[0]?.prompts ?? 0);
  }

  // ── THE ONE WALL: the monthly prompt allowance (0061) ────────────────
  //
  // Prompts are what the plan is SOLD by — 500 on Pro, 1,000 on Max — so they
  // are the only number that can stop a customer. The token pool and the
  // Tunis-day cap that used to gate this separately are retired: they were
  // selling units nobody had bought, and the prompt count is the same work
  // measured in the unit the pricing page quotes.
  //
  // The token sum is still READ and returned (`usedTokensBy`, `tokenLimits`)
  // because the dashboard spends it on the usage chart and on cost reporting.
  // Reading is not enforcing; nothing here removes an alias for tokens.
  //
  // A pinned (pre-0061) subscription carries `promptLimit: null` — it bought
  // a token pool as its own terms, and cutting it by a prompt allowance it
  // never agreed to would be the mid-period switch 0060 exists to prevent.
  // Those rows therefore have no wall at all until they renew onto the new
  // ladder, which is the honest reading of what they paid for.
  const promptsExhausted = promptLimit !== null && promptsUsed >= promptLimit;
  return {
    effect,
    entitled,
    allowed: promptsExhausted ? [] : entitled,
    tokenLimits,
    usedTokensBy,
    period: window,
    planCode: row.plan_code,
    promptsUsed: promptLimit === null ? null : promptsUsed,
    promptLimit,
  };
}
