/**
 * DB-backed quota wall — the single source of allowed models.
 *
 * Used by BOTH enforce_prompt_limits (5m) and sync (plan change +
 * hourly backstop) so they cannot disagree. Rule: allowed = entitled
 * WHERE tokens_used < token_limit, windowed on the Tunis calendar day
 * for daily-quota subscriptions (0025), else the legacy monthly window
 * (subscription period else calendar month — same as dashboard bundle).
 * Renewal restores: a new day starts with zero usage in it.
 *
 * Token-only since 0023. `prompt_count` stays in the ledger for analytics
 * but is never read here.
 */
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  computeTokenAllowedModels,
  tunisDayWindow,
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

  // Two walls, both must allow. The token pool is the backstop (0023/0061);
  // the prompt allowance is the visible quota for a plan sold after 0061.
  // Enforcing the stricter one means a bug in the prompt counter cannot grant
  // unlimited access, and a bug in the token sum cannot either.
  const tokenAllowed = computeTokenAllowedModels(entitled, tokenLimits, usedTokensBy);
  const promptsExhausted = promptLimit !== null && promptsUsed >= promptLimit;
  const allowed = promptsExhausted ? [] : tokenAllowed;
  // ── Daily cap (0043). ────────────────────────────────────────────────
  // The pool is monthly, so without this one good day can spend the whole
  // allowance and the customer sits cut off until the period ends. The cap
  // bounds the operator's worst case (one day of margin, not one month) and
  // the customer's blast radius at the same time.
  //
  // A second query, not a UNION: the windows differ and a row can count in
  // both. NULL/0 cap = no daily limit, so a plan that never sets one
  // behaves exactly as before.
  // Pinned terms carry their own cap. A customer on a pre-0060 Pro had NO
  // daily cap; reading the new plan's cap here would throttle them the moment
  // the plan row changed, which is the mid-period switch we are preventing.
  const dailyCap = Number(
    pinned ? pinned.dailyTokenCap ?? 0 : row.daily_token_cap ?? 0,
  );
  let dailyExhausted = false;
  if (dailyCap > 0) {
    const today = tunisDayWindow();
    const dayRows = (await db.execute(sql`
      SELECT COALESCE(SUM(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS tokens
        FROM usage_records u
       WHERE u.organization_id = ${organizationId}::uuid
         AND u.occurred_at >= ${today.start.toISOString()}::timestamptz
         AND u.occurred_at < ${today.end.toISOString()}::timestamptz
    `)) as unknown as { tokens: string | number }[];
    dailyExhausted = Number(dayRows[0]?.tokens ?? 0) >= dailyCap;
  }
  return {
    effect, entitled,
    allowed: dailyExhausted ? [] : allowed,
    tokenLimits, usedTokensBy, period: window, planCode: row.plan_code,
    promptsUsed: promptLimit === null ? null : promptsUsed,
    promptLimit,
  };
}
