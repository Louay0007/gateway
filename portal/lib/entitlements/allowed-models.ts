/**
 * DB-backed quota wall — the single source of allowed models.
 *
 * Used by BOTH enforce_prompt_limits (5m) and sync (plan change +
 * hourly backstop) so they cannot disagree.
 *
 * THE WALL IS PROMPTS, AND ONLY PROMPTS (0061). A plan sells a number of
 * human messages — 1,000 on Pro, 2,000 on Max (0077) — counted DISTINCT on
 * `prompt_id` (0059) so a retry or a tool round trip cannot spend two. When
 * that count reaches the allowance every alias is withdrawn until the period
 * rolls; below it, every entitled alias is allowed. Pay-as-you-go top-ups
 * (0077) add to the allowance until the period ends.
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
import { planKindFor, type PlanKind } from '@/lib/entitlements/plan-kind';
import { promptAllowanceOf, type PromptAllowance } from '@/lib/entitlements/prompt-allowance';
import { effectivePromptLimit } from '@/lib/payg/policy';
import { activeTopupPrompts } from '@/lib/payg/service';
import { readFreeChatUsage } from '@/lib/chat/daily-quota';

/**
 * The hidden `free` plan row, read once per call.
 *
 * 0066 inserts it with `public = FALSE` (it is not purchasable), so it is
 * looked up BY CODE, never through `listPlans()`. `getAllowedModels` and
 * `sync.ts` both go through here, so the free tier's models, daily cap and
 * token ceiling cannot drift between "what chat may use" and "what we push
 * to the gateway".
 *
 * Missing row is a hard configuration error, not a silent default: a free
 * tier with no model list would lock every card-less visitor out, and a
 * free tier with no ceiling would be unlimited spend. The migration's guards
 * prevent both, so a NULL here means the migration did not run — return a
 * conservative shape (fast+smart, the published daily cap) rather than cut.
 */
export interface FreePlanLimits {
  models: string[];
  chatDailyLimit: number;
  tokenLimits: Record<string, number>;
}

export async function freePlanLimits(): Promise<FreePlanLimits> {
  const rows = (await db.execute(sql`
    SELECT COALESCE(p.models, ARRAY['fast','smart']::text[]) AS models,
           COALESCE(p.chat_daily_limit, 30)                    AS chat_daily_limit,
           COALESCE(p.token_limits, '{}'::jsonb)               AS token_limits
      FROM plans p
     WHERE p.code = 'free'
     LIMIT 1
  `)) as unknown as {
    models: string[];
    chat_daily_limit: number;
    token_limits: Record<string, number>;
  }[];

  const row = rows[0];
  if (!row) {
    // Migration 0066 should have inserted the row. Falling back keeps a
    // visitor chatting on the published terms instead of hitting a paywall
    // because a deploy skipped a migration.
    return { models: ['fast', 'smart'], chatDailyLimit: 30, tokenLimits: { smart: 3_000_000 } };
  }
  const tokenLimits: Record<string, number> = {};
  for (const [k, v] of Object.entries(row.token_limits ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) tokenLimits[k] = v;
  }
  return {
    models: Array.isArray(row.models) && row.models.length > 0 ? row.models : ['fast', 'smart'],
    chatDailyLimit: Number(row.chat_daily_limit) > 0 ? Number(row.chat_daily_limit) : 30,
    tokenLimits,
  };
}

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

/**
 * Map a LiteLLM token id to the `api_keys.kind` it was minted as, for the
 * per-key allowlist split (0066).
 *
 * A chat key (`kind='chat'`) carries the agent chat; a personal/device key
 * carries the customer's own API traffic. They must receive DIFFERENT model
 * lists once the prompt wall fires — chat stays open, API closes — so the
 * sync/enforce jobs need to know which is which. An unknown token defaults
 * to `api` (fail closed on spend): the chat key is always tagged and known,
 * so an untagged key is far more likely to be a stray API credential.
 */
export async function keyKindForToken(
  organizationId: string,
  token: string,
): Promise<'chat' | 'api'> {
  const rows = (await db.execute(sql`
    SELECT kind FROM api_keys
     WHERE organization_id = ${organizationId}::uuid
       AND litellm_key_hash = ${token}
       AND revoked_at IS NULL
     LIMIT 1
  `)) as unknown as { kind: string }[];
  return rows[0]?.kind === 'chat' ? 'chat' : 'api';
}

/**
 * The model list a given key may carry right now, given the wall.
 *
 * `chat` keys get `chatModels`; everything else gets `apiModels`. Empty
 * becomes `[NO_MODEL]` downstream via `allowlistFor` — this returns the
 * raw list and leaves that translation to `lib/agentgateway/client.ts`, which
 * owns the "empty means unrestricted" trap.
 */
export function modelsForKeyKind(
  wall: Pick<AllowedModelsResult, 'chatModels' | 'apiModels'>,
  kind: 'chat' | 'api',
): string[] {
  return kind === 'chat' ? wall.chatModels : wall.apiModels;
}

export interface AllowedModelsResult {
  effect: Effect;
  /** Which wall applies: paid, trial, free, or cut (0066). */
  kind: PlanKind;
  /**
   * Every alias the PLAN entitles, quota aside — the list a key is minted
   * with and the models route reports per alias. Paid: the live plan's list
   * (or a pinned snapshot). Free: fast+smart. Cut: empty.
   */
  entitled: string[];
  /**
   * Aliases CHAT may use right now. Paid/trial: `entitled` (narrowed to
   * nothing only when cut). Free: fast+smart. Cut: empty.
   */
  chatModels: string[];
  /**
   * Aliases the API may use right now. Paid: `entitled` until the prompt
   * allowance is spent, then empty — chat is unaffected. Trial: same as
   * chat (it is metered). Free/cut: empty.
   */
  apiModels: string[];
  /**
   * Kept for the two callers that mean "what may CHAT use now" — the picker
   * (`lib/chat/screen.ts`) and the gateway push (`sync`/`enforce`). Alias of
   * `chatModels` so old call sites keep their meaning.
   */
  allowed: string[];
  /** Free tier only: today's count and cap, for the meter. Null otherwise. */
  dailyChat: { used: number; limit: number } | null;
  /** Raw blended tokens; the values SUM to the plan's shared pool (0039). */
  tokenLimits: Record<string, number>;
  /** Blended tokens used per alias in the window. 0023. */
  usedTokensBy: Record<string, number>;
  /** Human messages used on the API, counted once each (0059). Null when no prompt wall. */
  promptsUsed: number | null;
  /** The plan's API prompt allowance, or null for a pinned pre-0061 subscription. */
  promptLimit: number | null;
  /**
   * The prompt meter as a REPORT: used, limit, remaining, and whether it is
   * enforced. Filled even when `promptLimit` is null because the subscription
   * is pinned (then `enforced: false`) or when the plan publishes no
   * allowance (null). The API renders this; the wall still uses
   * `promptLimit`/`promptsUsed`.
   */
  promptAllowance: PromptAllowance | null;
  period: { start: Date; end: Date } | null;
  planCode: string | null;
}

export async function getAllowedModels(
  organizationId: string,
  /** The signed-in user, so a free account's meter can read their own day. */
  userId?: string,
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
    // No subscription row at all. That is now the FREE tier (0066), not a
    // cut: a brand-new signup and a cancelled customer both live here.
    const free = await freePlanLimits();
    const usedCount = userId
      ? (await readFreeChatUsage(userId, free.chatDailyLimit)).used
      : 0;
    return {
      effect: 'full',
      kind: 'free',
      entitled: free.models,
      chatModels: free.models,
      // Free accounts have no API keys, so no alias is API-spendable.
      apiModels: [],
      allowed: free.models,
      dailyChat: { used: usedCount, limit: free.chatDailyLimit },
      tokenLimits: free.tokenLimits,
      usedTokensBy: {},
      promptsUsed: null,
      promptLimit: null,
      // No subscription, no prompt meter: the free tier's quota is the
      // daily chat counter, reported as `dailyChat`.
      promptAllowance: null,
      // The reset is the Tunis day, which the counter owns; a null period
      // here keeps every window-reader honest that free has no monthly one.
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

  // ── Which kind of account is this, and therefore which wall applies ──
  const kind = planKindFor(row.plan_code, row.status);

  // FREE: a cancelled/expired subscription, or an abandoned checkout. The
  // row's plan is no longer what the customer may use — the free tier is.
  // So the plan's own models/prompt wall are ignored entirely: this account
  // chats on fast+smart, 30 a day, and has no API allowance.
  if (kind === 'free') {
    const free = await freePlanLimits();
    const usedCount = userId
      ? (await readFreeChatUsage(userId, free.chatDailyLimit)).used
      : 0;
    return {
      effect: 'full',
      kind: 'free',
      entitled: free.models,
      chatModels: free.models,
      apiModels: [],
      allowed: free.models,
      dailyChat: { used: usedCount, limit: free.chatDailyLimit },
      tokenLimits: free.tokenLimits,
      usedTokensBy: {},
      promptsUsed: null,
      promptLimit: null,
      // No subscription, no prompt meter: the free tier's quota is the
      // daily chat counter, reported as `dailyChat`.
      promptAllowance: null,
      period: null,
      planCode: row.plan_code,
    };
  }

  if (effect === 'cut' || kind === 'cut') {
    const window = usageWindowForSubscription(windowInput);
    return {
      effect: 'cut',
      kind: 'cut',
      entitled,
      chatModels: [],
      apiModels: [],
      allowed: [],
      dailyChat: null,
      tokenLimits: {},
      usedTokensBy: {},
      promptsUsed: null,
      promptLimit: null,
      // Cut account: nothing is spendable, so there is no meter to show.
      promptAllowance: null,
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

  // ── Prompt allowance (0061), counted against the API ONLY (0066) ────
  //
  // The visible quota for a plan bought after 0061. A pinned (pre-0061)
  // subscription carries no prompt allowance, and must NOT be cut by one it
  // never agreed to — its terms are the token pool above.
  //
  // THE CATALOGUE LIMIT IS READ EVEN WHEN PINNED. `promptLimit` (the wall)
  // stays null for pinned rows, but `promptAllowance` reports the catalogue's
  // number with `enforced: false`, because "how many have I used, out of
  // what" is a legitimate question on any account and `null` read as a broken
  // meter. The extra aggregate runs only for pinned orgs, which are
  // temporary by construction (they end at current_period_end).
  //
  // Counted DISTINCT on `prompt_id` among SUCCESSFUL HUMAN turns (2xx
  // inference route with `prompt_count > 0`), plus the no-id rows via
  // `prompt_count` so a missing id never reads as "unused". `null` allowance
  // = no prompt wall. The SQL below carries the full qualification.
  //
  // WHAT COUNTS DEPENDS ON THE KIND. Paid chat is unlimited, so a paid
  // account's prompts meter the API only — excluded by key kind (`chat`),
  // not by route, so an SDK on /v1/chat/completions still counts.
  const rawPromptLimit = Number((row.prompt_limits as Record<string, unknown>)?.all ?? 0);
  const catalogPromptLimit =
    Number.isFinite(rawPromptLimit) && rawPromptLimit > 0 ? rawPromptLimit : null;
  // Pay-as-you-go top-ups (0077) add to the plan allowance until the period
  // ends. The wall and the reported allowance both read the effective
  // number, so a granted pack lifts the 403 immediately.
  const topupPrompts = catalogPromptLimit !== null
    ? await activeTopupPrompts(organizationId)
    : 0;
  const effectiveLimit = effectivePromptLimit(catalogPromptLimit, topupPrompts);
  const promptLimit = pinned ? null : effectiveLimit;
  let promptsUsed = 0;
  if (effectiveLimit !== null) {
    // WHAT COUNTS AS A PROMPT (0066, corrected 2026-12-24):
    //
    //   - a SUCCESSFUL inference request: 2xx on chat/messages/responses.
    //     Failures (401/403/500) and non-inference calls (models,
    //     count_tokens) never spend a prompt, whatever the client headers
    //     said — the old rule let the measured header override both.
    //   - a HUMAN message: `prompt_count > 0`. The portal's background calls
    //     (memory extraction) and agent tool-continuation turns carry
    //     `prompt_count = 0` and must not be COUNTed as a distinct prompt_id
    //     even though they carry one.
    //
    // A chat turn is identified by its key, not its route: an SDK on
    // /v1/chat/completions is API traffic and must count, the portal's
    // chat is not. Match on the resolved key id, and on the key hash when
    // the collector could not resolve one — a chat turn with a NULL
    // api_key_id must still never spend a prompt.
    const keyFilter =
      kind === 'trial'
        ? sql``
        : sql`AND NOT EXISTS (
              SELECT 1 FROM api_keys k
               WHERE k.kind = 'chat'
                 AND (k.id = u.api_key_id
                      OR (u.api_key_id IS NULL AND k.key_hash = u.upstream_key_hash))
            )`;
    const promptRows = (await db.execute(sql`
      SELECT COALESCE(COUNT(DISTINCT CASE WHEN u.prompt_count > 0 THEN u.prompt_id END), 0)
           + COALESCE(SUM(CASE WHEN u.prompt_id IS NULL AND u.prompt_count > 0 THEN u.prompt_count ELSE 0 END), 0) AS prompts
        FROM usage_records u
       WHERE u.organization_id = ${organizationId}::uuid
         AND u.occurred_at >= ${window.start.toISOString()}::timestamptz
         AND u.occurred_at <  ${window.end.toISOString()}::timestamptz
         AND u.status_code >= 200 AND u.status_code < 300
         AND u.route IN ('chat','messages','responses','chat_completions')
         ${keyFilter}
    `)) as unknown as { prompts: string | number }[];
    promptsUsed = Number(promptRows[0]?.prompts ?? 0);
  }

  // ── The prompt wall stops the API, never the chat ───────────────────
  //
  // Prompts are what the plan is SOLD by — 1,000 on Pro, 2,000 on Max — but
  // since 0066 they meter the API only. So exhaustion empties `apiModels`,
  // and `chatModels` stays the full entitled list: a paid customer can spend
  // every prompt on Claude Code and still chat, which is the product.
  //
  // The TRIAL is the exception: its 50 prompts are shared by chat and API
  // (it is an evaluation, not a free month of Pro), so a spent trial narrows
  // both lists. `kind === 'trial'` selects that.
  //
  // A pinned (pre-0061) subscription carries `promptLimit: null` — no wall.
  const promptsExhausted = promptLimit !== null && promptsUsed >= promptLimit;
  const meteredTogether = kind === 'trial';
  const chatModels = meteredTogether && promptsExhausted ? [] : entitled;
  const apiModels = promptsExhausted ? [] : entitled;

  return {
    effect,
    kind,
    entitled,
    chatModels,
    apiModels,
    // `allowed` keeps its old meaning for the picker and the gateway push:
    // what CHAT may use now.
    allowed: chatModels,
    dailyChat: null,
    tokenLimits,
    usedTokensBy,
    period: window,
    planCode: row.plan_code,
    promptsUsed: promptLimit === null ? null : promptsUsed,
    promptLimit,
    promptAllowance: promptAllowanceOf(effectiveLimit, promptsUsed, promptLimit !== null),
  };
}
