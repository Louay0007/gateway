/**
 * Subscription lifecycle — the state machine, provider-neutral.
 *
 * MVP shape (2026-10-11): individual accounts, two plans, no trials, no
 * free tier. A new account owns an org and a LiteLLM team but NO
 * subscription — that absence IS the paywall (`planState ===
 * 'no_subscription'`), and it is what stops key creation before payment.
 *
 * The machine:
 *
 *   no_subscription ──beginCheckout──▶ incomplete ──callback(activated)──▶ active
 *                                          │                              │
 *                                          │                    payment_failed│
 *                                          │                              ▼
 *                                          │                           past_due ─┐
 *                                          │                              │      │ activated
 *                                    (expired: stays incomplete,          │      │
 *                                     a new checkout reuses the row)     │      │
 *                                          │                    canceled ◀┘──────┘
 *                                          ▼
 *                                    changePlan (live subs only) ──▶ sync
 *
 * Two rules the implementation refuses to break:
 *
 *   1. EVERY transition calls syncOrganizationEntitlements(). The
 *      gateway is the enforcement point; local rows are the cache. A
 *      transition that does not push is a customer who paid (or
 *      cancelled) with no matching access change.
 *
 *   2. Callbacks are idempotent. `billing_events` dedupes on the
 *  provider's event id BEFORE any state change,
 *      so a replayed callback is a no-op, not a double-activation.
 *
 * `past_due` deliberately keeps access: grace period, cut on `unpaid`.
 * The status→effect map already encodes that in lib/entitlements/policy.
 */

import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { BILLABLE_TOKEN_COLUMNS, tunisDayWindow } from '@/lib/entitlements/quota';
import {
  apiKeys,
  auditLog,
  billingEvents,
  entitlements,
  organizations,
  paymentsD17,
  plans,
  subscriptions,
  usageRecords,
} from '@/db/schema';
import { appendAudit } from '@/lib/audit';
import {
  BillingError,
  planStateFromStatus,
  safeReturnPath,
  summarizePlan,
  type PlanState,
  type PlanSummary,
} from './state';
import { syncOrganizationEntitlements } from '@/lib/entitlements/sync';
import {
  usageWindowForSubscription,
  tokenPoolFromLimits,
  tokensUsedInWindow,
} from '@/lib/entitlements/quota';
import { billingProvider, resolveBillingProvider } from './index';
import { loadD17Payment } from './d17';
import { log } from '@/lib/log';
import type { ProviderEvent } from './types';

// ───────────────────────────────────────────────────────────────────────
//  Reading state
// ───────────────────────────────────────────────────────────────────────

/** The org's one subscription row, if any.
 *
 * Newest-first by created_at so that if an org ever has multiple rows
 * (e.g., after a migration bug or a future multi-subscription feature),
 * we always read the latest rather than an arbitrary one. Mirrors the
 * same pattern used by loadD17Payment() for the same reason. */
async function loadSubscription(organizationId: string) {
  return db.query.subscriptions.findFirst({
    where: eq(subscriptions.organizationId, organizationId),
    orderBy: (t, { desc }) => [desc(t.createdAt)],
  });
}

async function loadPlan(planId: string) {
  return db.query.plans.findFirst({ where: eq(plans.id, planId) });
}

export async function planStateFor(organizationId: string): Promise<{
  state: PlanState;
  plan: PlanSummary | null;
  subscription: typeof subscriptions.$inferSelect | null;
}> {
  const sub = await loadSubscription(organizationId);
  if (!sub) return { state: 'no_subscription', plan: null, subscription: null };
  const plan = await loadPlan(sub.planId);

  let state = planStateFromStatus(sub.status);

  // `incomplete` alone means NOTHING happened: the customer opened a
  // checkout (D17 or Dodo) and closed it without paying. Showing "payment
  // pending" for that turns an abandoned checkout into a stuck-looking
  // plan, so it stays `no_subscription` — the paywall. An incomplete row
  // only reads `pending` once there is real payment evidence: a D17 proof
  // awaiting staff verification. Dodo has no local evidence before its
  // webhook — an unpaid Dodo checkout never lights up anything here.
  //
  // The queue reserving a D17 row at checkout time has status
  // `pending_payment` and does NOT count — reserving is a window, not a
  // payment. `rejected`/`expired` proof also reads as no evidence again.
  if (sub.status === 'incomplete' && state === 'pending') {
    const [proof] = await db
      .select({ id: paymentsD17.id })
      .from(paymentsD17)
      .where(and(eq(paymentsD17.subscriptionId, sub.id), eq(paymentsD17.status, 'proof_submitted')))
      .limit(1);
    if (!proof) state = 'no_subscription';
  }

  return {
    state,
    plan: plan ? summarizePlan(plan) : null,
    subscription: sub,
  };
}

/** Public plans, cheapest first — the pricing page and the chooser. */
export async function listPlans(): Promise<PlanSummary[]> {
  const rows = await db
    .select()
    .from(plans)
    .where(eq(plans.public, true))
    .orderBy(plans.sortOrder);
  const now = new Date();
  return rows.map((row) => summarizePlan(row, now));
}

// ───────────────────────────────────────────────────────────────────────
//  The dashboard bundle — "my plan, my limits, my usage"
// ───────────────────────────────────────────────────────────────────────

function currentPeriod(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Usage window for an org (0038).
 *
 * Monthly subscriptions (dailyQuota FALSE — every row since 0038): the
 * SUBSCRIPTION PERIOD when one exists, calendar month otherwise. The token
 * budgets are monthly totals, so the window they are measured against must
 * be the period the customer paid for.
 *
 * A `dailyQuota` TRUE row still resolves to the Tunis calendar day (0025's
 * shape, kept for a single row an operator wants on a daily window). No plan
 * ships that way.
 *
 * `billing_period` on the ledger is date_trunc('month', occurred_at) — a
 * CALENDAR month, kept as a chart accelerator for the rollup. The bundle —
 * the number a customer is shown — uses the quota window, which is what the
 * gateway wall (`getAllowedModels`) sums over. The two MUST agree: the
 * banner, meters, device pre-check and gateway wall read one value.
 */
function usageWindowFor(
  subscription: {
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    dailyQuota?: boolean | null;
  } | null,
  now?: Date,
): { start: Date; end: Date } {
  // Shared helper — single window definition for bundle + wall.
  return usageWindowForSubscription(
    subscription
      ? {
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd: subscription.currentPeriodEnd,
          dailyQuota: subscription.dailyQuota,
        }
      : null,
    now,
  );
}

/**
 * Everything the dashboard renders, derived from the ledger.
 *
 * "Every number shown must be derivable from usage_records" — so usage is
 * aggregated from the ledger here, not read from the rollup cache. The rollup stays what it is (a fast cache for
 * charts), and never the thing the customer's spend number comes from.
 */
export async function subscriptionBundle(organizationId: string): Promise<{
  state: PlanState;
  plan: PlanSummary | null;
  subscription: {
    /** Also the D17 checkout path segment — see the projection below. */
    id: string;
    status: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  entitlement: { status: string; syncedAt: string | null; lastError: string | null } | null;
  period: { start: string; end: string };
  /**
   * What the token budgets reset against (0038).
   *
   * Every shipping row is `period` (monthly). Exposed because the customer
   * copy differs — "resets at midnight Tunis time" is wrong and misleading
   * for a monthly budget, and the device endpoint builds that message.
   */
  cadence: 'daily' | 'period';
  usage: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    costUpstreamUsd: number;
    costCustomerUsd: number;
  };
  /** Blended tokens used per alias in the window — the spend breakdown. */
  tokensByModel: Record<string, number>;
  /**
   * The plan's SHARED allowance and what of it is spent (0039).
   *
   * `null` pool = unlimited. The customer spends it on whichever alias they
   * like, so these are the only two numbers that describe "how much is
   * left"; every per-alias figure would be a different lie.
   */
  poolTokens: number | null;
  poolUsedTokens: number;
  /** Daily blended-token cap (0043). Null = no daily limit. */
  dailyTokenCap: number | null;
  /** Blended tokens used since Tunis midnight. */
  dailyUsedTokens: number;
  /** Which aliases are exhausted on tokens. Uniform under one pool. */
  exhaustedByModel: Record<string, 'tokens' | null>;
  /**
   * THE QUOTA THE CUSTOMER IS ACTUALLY SOLD AND ACTUALLY STOPPED BY.
   *
   * Human messages used this period, counted the way `usage_records` counts
   * them (DISTINCT `prompt_id`, 0059), and the plan's allowance. `null`
   * allowance = this row has no prompt wall (a pinned pre-0061 subscription,
   * or a plan that carries none), which is why the dashboard must render
   * "unlimited" rather than inventing a denominator.
   *
   * Token figures above stay for the chart and the cost lines. They no longer
   * block anything, so nothing in the UI may present them as a quota the
   * customer can run out of.
   */
  promptsUsed: number | null;
  promptLimit: number | null;
  limits: PlanSummary | null;
  keys: { active: number; max: number | null };
  d17PaymentStatus: string | null;
}> {
  const [{ state, plan, subscription }, ent, usage, activeKeys] = await Promise.all([
    planStateFor(organizationId),
    db.query.entitlements.findFirst({
      where: eq(entitlements.organizationId, organizationId),
    }),
    (async () => {
      // Window first: Tunis day for daily rows, subscription period /
      // calendar fallback for grandfathered rows. The window must be known
      // before the query, but planStateFor runs concurrently above — so
      // load the subscription row here too. One extra indexed lookup is
      // cheaper than attributing spend to the wrong window.
      const subRow = await loadSubscription(organizationId);
      const window = usageWindowFor(
        subRow
          ? {
              currentPeriodStart: subRow.currentPeriodStart,
              currentPeriodEnd: subRow.currentPeriodEnd,
              dailyQuota: subRow.dailyQuota,
            }
          : null,
      );
      const [row] = await db
        .select({
          requests: sql<number>`count(*)`,
          // THE QUOTA, in the same aggregate as the rest of the window.
          //
          // Counted exactly as `allowed-models.ts` counts it — DISTINCT on
          // `prompt_id`, plus the pre-0059 rows that carry only
          // `prompt_count` — so the number on this screen and the number the
          // gateway enforces cannot drift. A retry or a tool round trip is
          // one prompt, which is the whole product claim.
          // `prompt_id` is added by 0059 and is NOT declared in db/schema.ts,
          // so it is named here rather than through the table object — the
          // same raw reference `allowed-models.ts` uses. Both must count
          // identically or the screen and the wall disagree.
          //
          // API ONLY (0066): paid chat is unlimited, so a chat turn must not
          // count here. `route IN ('messages','responses')` excludes the
          // portal's `route='chat'` rows, and the `kind='chat'` key filter
          // is the second belt. Keep this predicate byte-identical to the one
          // in `allowed-models.ts` — `tests/prompt-api-only.test.ts` pins it.
          prompts: sql<number>`coalesce(count(distinct u.prompt_id), 0)
            + coalesce(sum(case when u.prompt_id is null then u.prompt_count else 0 end), 0)`,
          promptsApi: sql<number>`coalesce(count(distinct u.prompt_id) filter (
              where u.route in ('messages','responses')
                and (u.api_key_id is null or u.api_key_id not in (
                  select id from api_keys where kind = 'chat'
                ))
            ), 0)`,
          inputTokens: sql<number>`coalesce(sum(${usageRecords.inputTokens}), 0)`,
          outputTokens: sql<number>`coalesce(sum(${usageRecords.outputTokens}), 0)`,
          cacheReadTokens: sql<number>`coalesce(sum(${usageRecords.cacheReadTokens}), 0)`,
          costUpstreamUsd: sql<string>`coalesce(sum(${usageRecords.costUpstreamUsd}), 0)`,
          costCustomerUsd: sql<string>`coalesce(sum(${usageRecords.costCustomerUsd}), 0)`,
        })
        .from(usageRecords)
        .where(
          and(
            eq(usageRecords.organizationId, organizationId),
            sql`${usageRecords.occurredAt} >= ${window.start.toISOString()}::timestamptz`,
            sql`${usageRecords.occurredAt} < ${window.end.toISOString()}::timestamptz`,
          ),
        );

      // Blended tokens per alias for the same window (0023/0028): fresh
      // input + output + cache writes + cache reads. `fresh_input_tokens`
      // is the normalised column — using raw `input_tokens` here counted
      // the cached portion twice, which made the dashboard report ~2× the
      // usage the provider actually metered. The model column already
      // holds the alias (fast/smart/frontier) via aliasForRow(). This is
      // the ONLY quota signal; prompt_count is no longer read here.
      const usageRows = await db.execute(sql`
        SELECT u.model,
               coalesce(sum(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS tokens
          FROM usage_records u
         WHERE u.organization_id = ${organizationId}::uuid
           AND u.occurred_at >= ${window.start.toISOString()}::timestamptz
           AND u.occurred_at <  ${window.end.toISOString()}::timestamptz
         GROUP BY u.model
      `) as unknown as { model: string; tokens: string | number }[];

      const tokensByModel: Record<string, number> = {};
      for (const r of usageRows) {
        if (r.model) tokensByModel[r.model] = Number(r.tokens ?? 0);
      }

      return {
        requests: Number(row?.requests ?? 0),
        prompts: Number(row?.prompts ?? 0),
        // API-only prompt count (0066): the number the paid prompt wall
        // enforces, so the dashboard's "prompts left" matches the API.
        promptsApi: Number((row as { promptsApi?: number })?.promptsApi ?? 0),
        inputTokens: Number(row?.inputTokens ?? 0),
        outputTokens: Number(row?.outputTokens ?? 0),
        cacheReadTokens: Number(row?.cacheReadTokens ?? 0),
        costUpstreamUsd: Number(row?.costUpstreamUsd ?? 0),
        costCustomerUsd: Number(row?.costCustomerUsd ?? 0),
        tokensByModel,
        window,
        // Same row that produced the window decides the cadence, so the
        // message and the arithmetic cannot disagree.
        cadence: (subRow?.dailyQuota === true ? 'daily' : 'period') as 'daily' | 'period',
      };
    })(),
    db
      .select({ count: sql<number>`count(*)` })
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.organizationId, organizationId),
          sql`${apiKeys.revokedAt} IS NULL`,
          // The chat product's own credential (kind='chat',
          // lib/chat/key.ts) is not a key the customer created or can use
          // from a script. Counting it here would show "1 of 3" on the keys
          // tab of an account with NO keys, and then let them mint only two
          // more — the ceiling would be spent by a feature they never asked
          // for. Same exclusion as countActiveKeys and listActiveKeys.
          sql`${apiKeys.kind} <> 'chat'`,
        ),
      ),
      ]);

  // Token spend, for DISPLAY AND COST REPORTING ONLY.
  //
  // It no longer decides access: the wall is the monthly prompt allowance
  // (lib/entitlements/allowed-models.ts). These figures still feed the usage
  // chart and the reconciliation, so they are computed — but a customer who
  // has spent more tokens than the plan's pool is not cut off, so nothing
  // below may read this as "blocked".
  const tokenPool = tokenPoolFromLimits(plan?.tokenLimits ?? {});
  const poolUsed = tokensUsedInWindow(usage.tokensByModel);
  // The prompt allowance, read from the same field `allowed-models.ts` reads
  // (`prompt_limits.all`) so the screen and the wall cannot disagree. Null =
  // this plan states no prompt count, which is how a pinned pre-0061 row or
  // an unpriced tier reads; the dashboard renders that as unlimited.
  const promptLimit = plan?.promptLimit ?? null;
  // Today's spend, in the same unit as the pool. Loaded only when a cap is
  // set: a plan with no daily limit should not pay for the query, and the
  // UI shows nothing for it either.
  const dailyCap = plan?.dailyTokenCap ?? null;
  let dailyUsed = 0;
  if (dailyCap !== null && dailyCap > 0) {
    const today = tunisDayWindow();
    const [dayRow] = (await db.execute(sql`
      SELECT COALESCE(SUM(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS tokens
        FROM usage_records u
       WHERE u.organization_id = ${organizationId}::uuid
         AND u.occurred_at >= ${today.start.toISOString()}::timestamptz
         AND u.occurred_at < ${today.end.toISOString()}::timestamptz
    `)) as unknown as { tokens: string | number }[];
    dailyUsed = Number(dayRow?.tokens ?? 0);
  }

  return {
    state,
    plan,
    subscription: subscription
      ? {
          // The id is the D17 checkout page's path segment
          // (/checkout/d17/[subscriptionId]). Exposing it to the customer's
          // own session is not a disclosure — the route re-checks org
          // ownership — and without it the pending state cannot offer a
          // "continue your transfer" link.
          id: subscription.id,
          status: subscription.status,
          currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        }
      : null,
    entitlement: ent
      ? { status: ent.status, syncedAt: ent.syncedAt?.toISOString() ?? null, lastError: ent.lastError }
      : null,
    // The period the usage window actually covers: subscription period
    // when known, calendar fallback. Token budgets are measured against
    // this window — not always the calendar month.
    period: {
      start: usage.window.start.toISOString(),
      end: usage.window.end.toISOString(),
    },
    cadence: usage.cadence,
    usage: {
      requests: usage.requests,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens,
      costUpstreamUsd: usage.costUpstreamUsd,
      costCustomerUsd: usage.costCustomerUsd,
    },
    tokensByModel: usage.tokensByModel,
    // The plan's token figures, reported but never enforced. `poolTokens`
    // tells a customer the SIZE of the allowance they were sold; `poolUsed`
    // is what they spent on it. Neither blocks anything — see
    // `promptsUsed`/`promptLimit` for the quota that does.
    poolTokens: tokenPool,
    poolUsedTokens: poolUsed,
    dailyTokenCap: plan?.dailyTokenCap ?? null,
    dailyUsedTokens: dailyUsed,
    // NOTHING is ever 'tokens'-exhausted now. The map is kept so the banner,
    // meters and device pre-check keep one shape to read, but every entry is
    // null: an alias is withdrawn for a spent PROMPT allowance, which is a
    // plan-level fact, and never for token volume.
    exhaustedByModel: Object.fromEntries(
      (plan?.models ?? []).map((alias) => [alias, null]),
    ),
    // The quota the customer is sold and stopped by. `promptLimit` comes
    // from the plan's own `prompt_limits.all`; a plan that states none (a
    // pinned pre-0061 row, or one sold without a prompt count) yields null,
    // and the UI reads that as unlimited rather than dividing by zero.
    //
    // API prompts under (0066): the wall counts API routes only, so this is
    // the API count, not the total. Paid chat does not appear here.
    promptsUsed: promptLimit !== null ? usage.promptsApi : null,
    promptLimit,
    limits: plan,
    keys: { active: Number(activeKeys[0]?.count ?? 0), max: plan?.maxKeys ?? null },
    d17PaymentStatus: subscription
      ? (await loadD17Payment(subscription.id))?.status ?? null
      : null,
  };
}

// ───────────────────────────────────────────────────────────────────────
//  The lifecycle
// ───────────────────────────────────────────────────────────────────────

function periodEndFromNow(): Date {
  const end = new Date();
  end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

/**
 * Renewal window: a live subscription may start checkout again when its
 * period ends within this many days, or has already lapsed (grace).
 * Outside the window the same-plan 409 stands.
 */
export const RENEWAL_WINDOW_DAYS = 7;

function isRenewable(sub: typeof subscriptions.$inferSelect): boolean {
  if (!sub.currentPeriodEnd) return true; // no period yet — treat as renewable
  const now = new Date();
  const windowStart = new Date(sub.currentPeriodEnd.getTime() - RENEWAL_WINDOW_DAYS * 86400000);
  return now >= windowStart;
}

async function planByCode(planCode: string) {
  const plan = await db.query.plans.findFirst({ where: eq(plans.code, planCode) });
  if (!plan || !plan.public) {
    throw new BillingError('validation', 'That plan is not available.');
  }
  return plan;
}

/**
 * Start checkout. Creates (or reuses) the org's single subscription row
 * in `incomplete` and asks the provider where to pay.
 *
 * `providerName` is the customer's payment-method choice ('d17' picks
 * the La Poste flow even when another provider is the deployment
 * default). Absent → the configured provider. Reuse rather than insert:
 * the org has exactly one subscription row across its lifetime. A second
 * live row would violate `subscriptions_one_live_idx`, and a row per
 * attempt would leave canceled debris for the admin tooling to sweep.
 *
 * RENEWALS (0007): a live subscription on the SAME plan may start checkout
 * again when its period ends within RENEWAL_WINDOW_DAYS or has already
 * lapsed. Outside the window the 409 stands — an "already subscribed"
 * customer clicking checkout mid-period has a stale page, not a renewal.
 * A live subscription on a DIFFERENT plan still 409s: that path is
 * `changePlan`, not checkout. The one-row-per-org invariant is preserved:
 * renewal reuses the same row, rolling its period forward on activation.
 */
export async function beginCheckout(
  organizationId: string,
  planCode: string,
  actorUserId: string,
  providerName?: string | null,
  /**
   * Where the customer lands after paying, as asked by the screen that
   * started the checkout. Validated by `safeReturnPath`, so a caller cannot
   * turn this into an open redirect, and `null`/garbage collapses to the
   * default rather than failing a payment over a bad query string.
   */
  returnPath?: string | null,
): Promise<{ intent: Awaited<ReturnType<typeof billingProvider.begin>>; changed: boolean }> {
  const provider = resolveBillingProvider(providerName);
  const plan = await planByCode(planCode);

  // A suspended account must not be able to re-enter the money path. The
  // entitlement sync already cuts a suspended org's keys; this stops the
  // checkout button from creating new payment claims on top of a frozen
  // account (0009 admin console).
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
  });
  if (org && org.status !== 'active') {
    throw new BillingError(
      'forbidden',
      'This account is suspended. Contact support before subscribing.',
    );
  }

  const existing = await loadSubscription(organizationId);

  if (existing) {
    // trialing is live: a redeemed trial grants full access for its window
    // (lib/trial/service.ts, migration 0017). Omitting it here would let
    // beginCheckout clobber an active trial by resetting status to
    // incomplete — the same class of bug that destroyed activated D17
    // subscriptions when a second checkout ran after approval.
    const live = ['active', 'past_due', 'paused', 'trialing'].includes(existing.status);
    if (live) {
      if (existing.planId !== plan.id) {
        throw new BillingError(
          'conflict',
          'You already have an active subscription — change your plan instead of checking out again.',
        );
      }
      // Same plan, live: only a renewal in window may proceed.
      if (!isRenewable(existing)) {
        throw new BillingError('conflict', 'You are already subscribed to this plan.');
      }
      // In window: fall through to provider.begin, which creates a new
      // payment row for the next period (d17.ts reuses an open row if one
      // is already alive, so double-clicking checkout cannot pile up).
    } else {
      // Non-live but a paid D17 payment exists: the subscription was
      // activated and then clobbered (or the activation raced with a
      // second checkout). Refuse rather than create another pending
      // payment on top of money already received. The customer should
      // contact support or use the admin retry-entitlement-sync surface;
      // starting a new checkout would orphan the paid row.
      // D17-SHAPED ON PURPOSE. Only the D17 rail leaves a `payments_d17`
      // row, so a Dodo subscription always falls through this guard
      // harmlessly — there is nothing to query and nothing to orphan.
      const paidD17 = await db.query.paymentsD17.findFirst({
        where: and(
          eq(paymentsD17.subscriptionId, existing.id),
          eq(paymentsD17.status, 'paid' as never),
        ),
      });
      if (paidD17) {
        throw new BillingError(
          'conflict',
          'A payment for this subscription was already approved. Contact support if your plan has not activated.',
        );
      }
    }
  }

  const now = new Date();
  const isRenewal = Boolean(
    existing &&
      ['active', 'past_due', 'paused', 'trialing'].includes(existing.status) &&
      existing.planId === plan.id,
  );

  const sub = !existing
    ? (
        await db
          .insert(subscriptions)
          .values({
            organizationId,
            planId: plan.id,
            status: 'incomplete',
            // Recorded on the row, not inferred from the deployment
            // default: with two rails live, the *configured* provider is
            // not necessarily the one that sold this subscription, and
            // the audit log used to record exactly that wrong value.
            provider: provider.name,
            updatedAt: now,
          })
          .returning()
      )[0]
    : isRenewal
      ? existing
      : (
          await db
            .update(subscriptions)
            .set({
              planId: plan.id,
              status: 'incomplete',
              provider: provider.name,
              providerCustomerId: existing.providerCustomerId,
              providerSubscriptionId: null,
              currentPeriodStart: null,
              currentPeriodEnd: null,
              cancelAtPeriodEnd: false,
              updatedAt: now,
            })
            .where(eq(subscriptions.id, existing.id))
            .returning()
        )[0];

  if (!sub) throw new BillingError('internal', 'Could not start checkout.');

  const intent = await provider.begin({
    organizationId,
    planCode,
    subscriptionId: sub.id,
    // Not hardcoded to /dashboard/billing any more: a customer who pays
    // from `/settings?tab=plan` used to be dropped into the other shell,
    // which reads as "where did my account go" right after handing over
    // money. Validated here so the rule has one home.
    returnUrl: safeReturnPath(returnPath),
  });

  await db
    .update(subscriptions)
    .set({ providerSubscriptionId: intent.providerReference, updatedAt: new Date() })
    .where(eq(subscriptions.id, sub.id));

  await appendAudit({
    actorType: 'user',
    actorId: actorUserId,
    organizationId,
    action: 'subscription.checkout_started',
    targetType: 'subscription',
    targetId: sub.id,
    after: { planCode, provider: provider.name },
  });

  return { intent, changed: true };
}

/**
 * Apply a verified provider callback. Idempotent by event id.
 *
 * The insert into `billing_events` IS the idempotency: if the event was
 * seen before the function returns early, before touching the
 * subscription. A callback we cannot apply (unknown org, plan mismatch)
 * is recorded with its error and rethrown, so the provider retries.
 */
export async function applyCallback(event: ProviderEvent): Promise<{
  applied: boolean;
  duplicate: boolean;
  state: PlanState;
}> {
  const claimed = await db
    .insert(billingEvents)
    .values({ id: event.id, type: event.kind })
    .onConflictDoNothing()
    .returning({ id: billingEvents.id });

  if (claimed.length === 0) {
    return { applied: false, duplicate: true, state: 'active' };
  }

  try {
    const sub = await loadSubscription(event.organizationId);
    if (!sub) {
      throw new BillingError('not_found', 'No subscription matches this payment.');
    }

    const plan = await loadPlan(sub.planId);
    if (!plan) throw new BillingError('not_found', 'Plan for this subscription is missing.');

    if (event.planCode && event.planCode !== plan.code) {
      throw new BillingError('conflict', 'Payment plan does not match the subscription.');
    }

    const before = { status: sub.status, planCode: plan.code };

    if (event.kind === 'subscription.activated') {
      // Period roll-forward, not "now + 1mo" blindly. A renewal approved
      // before the old period ends must start at the OLD end (early renewal
      // keeps its overlap days); a lapsed renewal starts now. Using now in
      // both cases would silently steal up to RENEWAL_WINDOW_DAYS from
      // every customer who pays early — the exact customers who pay on time.
      // An explicit event.periodEnd (dev provider, tests) wins when present.
      const now = new Date();
      let start: Date;
      let end: Date;
      if (event.periodEnd) {
        end = new Date(event.periodEnd);
        start = sub.currentPeriodStart ?? now;
        // If the event carries only an end (dev flow), derive start as
        // end minus one month rather than now, so early/late both read
        // correctly.
        if (!sub.currentPeriodStart || sub.status === 'incomplete') {
          start = new Date(end.getTime());
          start.setUTCMonth(start.getUTCMonth() - 1);
        }
      } else if (
        sub.currentPeriodEnd &&
        sub.currentPeriodEnd > now &&
        ['active', 'past_due', 'paused'].includes(sub.status)
      ) {
        start = sub.currentPeriodEnd;
        end = new Date(start.getTime());
        end.setUTCMonth(end.getUTCMonth() + 1);
      } else {
        start = now;
        end = periodEndFromNow();
      }
      await db
        .update(subscriptions)
        .set({
          status: 'active',
          currentPeriodStart: start,
          currentPeriodEnd: end,
          cancelAtPeriodEnd: false,
          // 0038: budgets are monthly, so a (re)activation must keep the row
          // on the PERIOD window. 0025 wrote TRUE here to move rows onto the
          // daily quota; leaving that would re-break every renewal back to a
          // 50M-per-DAY allowance, which is 30x what the plan sells.
          dailyQuota: false,
          // 0060: the new period starts on the CURRENT plan, so the pinned
          // terms of the old one are retired here. This is the switch: the
          // customer saw old terms until this instant and new ones after it.
          // Clearing on renewal (not on a timer) means a late renewal keeps
          // what it paid for instead of expiring early.
          grandfatheredTerms: null,
          lastProviderEventId: event.id,
          lastProviderEventAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id));
    } else if (event.kind === 'subscription.payment_failed') {
      // Grace period. Access stays; the banner is the nudge.
      await db
        .update(subscriptions)
        .set({
          status: sub.status === 'active' ? 'past_due' : sub.status,
          lastProviderEventId: event.id,
          lastProviderEventAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id));
    } else if (event.kind === 'subscription.canceled') {
      await db
        .update(subscriptions)
        .set({
          status: 'canceled',
          cancelAtPeriodEnd: true,
          lastProviderEventId: event.id,
          lastProviderEventAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id));
    }

    // THE rule: every transition pushes to the gateway.
    const sync = await syncOrganizationEntitlements(event.organizationId, `billing:${event.kind}`);
    if (!sync.ok) {
      throw new BillingError('upstream', `Entitlement sync failed: ${sync.error ?? 'unknown'}`);
    }

    const after = { status: event.kind, planCode: plan.code };
    await appendAudit({
      actorType: 'provider',
      actorId: event.id,
      organizationId: event.organizationId,
      action: `subscription.${event.kind}`,
      targetType: 'subscription',
      targetId: sub.id,
      before,
      // The row's own rail, NOT the configured one: with Dodo live, a D17
      // approval stamped `dodo` on the audit trail.
      after: { ...after, provider: sub.provider ?? billingProvider.name },
    });

    await db
      .update(billingEvents)
      .set({ processedAt: new Date() })
      .where(eq(billingEvents.id, event.id));

    const { state } = await planStateFor(event.organizationId);
    return { applied: true, duplicate: false, state };
  } catch (e) {
    await db
      .update(billingEvents)
      .set({
        attempts: sql`${billingEvents.attempts} + 1`,
        lastError: e instanceof Error ? e.message : String(e),
      })
      .where(eq(billingEvents.id, event.id));
    throw e;
  }
}

/**
 * Switch plans on a live subscription.
 *
 * The local row and the gateway limits change immediately; the
 * provider-side price change is a renewal-time swap until the chosen
 * PSP's proration API is wired (recorded in lib/billing/d17.ts).
 */
export async function changePlan(
  organizationId: string,
  planCode: string,
  actorUserId: string,
): Promise<{ plan: PlanSummary }> {
  const plan = await planByCode(planCode);
  const sub = await loadSubscription(organizationId);

  if (!sub || !['active', 'past_due', 'paused'].includes(sub.status)) {
    throw new BillingError('conflict', 'There is no active subscription to change.');
  }
  if (sub.planId === plan.id) {
    throw new BillingError('conflict', 'You are already subscribed to this plan.');
  }

  const before = { planCode: (await loadPlan(sub.planId))?.code ?? null, status: sub.status };
  await db
    .update(subscriptions)
    .set({
      planId: plan.id,
      cancelAtPeriodEnd: false,
      // 0038: a plan change keeps the PERIOD window. The new plan's monthly
      // budget applies from this instant, not from renewal — but measured
      // over the period, not a Tunis day (see the 0025 comment above).
      dailyQuota: false,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, sub.id));

  const sync = await syncOrganizationEntitlements(organizationId, 'billing:plan-changed');
  if (!sync.ok) {
    throw new BillingError('upstream', `Entitlement sync failed: ${sync.error ?? 'unknown'}`);
  }

  await appendAudit({
    actorType: 'user',
    actorId: actorUserId,
    organizationId,
    action: 'subscription.plan_changed',
    targetType: 'subscription',
    targetId: sub.id,
    before,
    after: { planCode, provider: billingProvider.name },
  });

  return { plan: summarizePlan(plan) };
}

/**
 * Cancel. Two modes:
 *
 *   immediate (default) — provider first, then local, then sync. Access
 *     is cut now. If the provider refuses, the local cut still happens:
 *     a customer who asked to stop must stop being able to spend, even
 *     if the provider's cancellation call fails — the failure is
 *     surfaced so billing can be refunded/handled manually, and the
 *     audit row records both halves.
 *
 *   atPeriodEnd — the kind cancel. `cancel_at_period_end` is set and
 *     NOTHING else changes: the customer keeps full access until
 *     `current_period_end`, because they paid for it. The
 *     `expire_subscriptions` job flips the status when the period
 *  actually ends (SQL first, then push).
 */
export async function cancelSubscription(
  organizationId: string,
  actorUserId: string,
  options: { atPeriodEnd?: boolean } = {},
): Promise<{ providerError?: string; atPeriodEnd?: boolean }> {
  const sub = await loadSubscription(organizationId);
  if (!sub || !['active', 'past_due', 'paused', 'incomplete'].includes(sub.status)) {
    throw new BillingError('conflict', 'There is no active subscription to cancel.');
  }

  if (options.atPeriodEnd) {
    if (sub.status === 'incomplete') {
      // A payment that never completed has no period to keep until.
      throw new BillingError('conflict', 'This subscription has not started yet.');
    }
    if (sub.cancelAtPeriodEnd) {
      throw new BillingError('conflict', 'This subscription is already set to cancel.');
    }
    await db
      .update(subscriptions)
      .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id));

    await appendAudit({
      actorType: 'user',
      actorId: actorUserId,
      organizationId,
      action: 'subscription.cancel_at_period_end',
      targetType: 'subscription',
      targetId: sub.id,
      after: {
        provider: sub.provider ?? billingProvider.name,
        currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      },
    });

    // No sync: access is unchanged until the period ends.
    return { atPeriodEnd: true };
  }

  let providerError: string | undefined;
  try {
    // Cancel on the rail that SOLD this subscription. The configured
    // default may be the other one, and cancelling there would leave the
    // real mandate alive — the customer keeps getting charged.
    await resolveBillingProvider(sub.provider).cancel({
      organizationId,
      providerSubscriptionId: sub.providerSubscriptionId,
    });
  } catch (e) {
    providerError = e instanceof Error ? e.message : String(e);
    log.error('billing: provider cancel failed', { organizationId, error: providerError });
  }

  await db
    .update(subscriptions)
    .set({ status: 'canceled', cancelAtPeriodEnd: true, updatedAt: new Date() })
    .where(eq(subscriptions.id, sub.id));

  const sync = await syncOrganizationEntitlements(organizationId, 'billing:canceled');
  if (!sync.ok) {
    throw new BillingError('upstream', `Entitlement sync failed: ${sync.error ?? 'unknown'}`);
  }

  await appendAudit({
    actorType: 'user',
    actorId: actorUserId,
    organizationId,
    action: 'subscription.canceled',
    targetType: 'subscription',
    targetId: sub.id,
    after: { provider: sub.provider ?? billingProvider.name, providerError: providerError ?? null },
  });

  return providerError ? { providerError } : {};
}

/**
 * Undo a pending "cancel at period end".
 *
 * The dashboard has always offered "Resume subscription", but nothing
 * could answer it: `cancelSubscription` is the only writer of
 * `cancelAtPeriodEnd`, and it only ever sets it to `true`. A customer who
 * clicked cancel by accident had no way back except contacting support.
 *
 * Guarded so it can only ever UNDO a pending cancellation:
 *   - the row must still be `active` — once the period has ended,
 *     `expire_subscriptions` has canceled it and the only route back is a
 *     new checkout (which reuses this same row);
 *   - `cancelAtPeriodEnd` must be true, otherwise there is nothing to undo
 *     and the caller's model of the account is stale.
 *
 * NO SYNC. Access never changed, so nothing changed for the gateway to
 * enforce — exactly like the `atPeriodEnd` cancel, which also deliberately
 * pushes nothing (see `cancelSubscription`).
 */
export async function resumeSubscription(
  organizationId: string,
  actorUserId: string,
): Promise<{ resumed: true; currentPeriodEnd: string | null }> {
  const sub = await loadSubscription(organizationId);
  if (!sub || sub.status !== 'active') {
    throw new BillingError('conflict', 'There is no active subscription to resume.');
  }
  if (!sub.cancelAtPeriodEnd) {
    throw new BillingError('conflict', 'This subscription is not scheduled to cancel.');
  }

  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: false, updatedAt: new Date() })
    .where(eq(subscriptions.id, sub.id));

  await appendAudit({
    actorType: 'user',
    actorId: actorUserId,
    organizationId,
    action: 'subscription.resumed',
    targetType: 'subscription',
    targetId: sub.id,
    after: {
      provider: sub.provider ?? billingProvider.name,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
    },
  });

  return {
    resumed: true,
    currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
  };
}

// ───────────────────────────────────────────────────────────────────────
//  Usage history — the ledger, filtered and paginated
// ───────────────────────────────────────────────────────────────────────

/**
 * One ledger row as the API returns it.
 *
 * NOT the raw `usage_records` row. Three things differ, each because the
 * raw row is the wrong shape for a client:
 *
 *   1. `cost_*_usd` are NUMERIC(14,8), which postgres-js hands back as
 *      STRINGS. `subscriptionBundle` has always `Number()`-ed them; this
 *      was the one endpoint that did not, so the dashboard's
 *      `usdPrecise(row.cost)` — `toLocaleString({style:"currency"})` —
 *      would have received a string.
 *   2. Timestamps are `Date` objects here and ISO strings everywhere else
 *      in the API (`subscriptionBundle` already serialises).
 *   3. `keyName` is joined in. The ledger stores `api_key_id`; a client
 *      holding only the ledger has a UUID and nothing to show in a "which
 *      key was this" column. Doing the join here means the dashboard does
 *      not need a second request to label its rows.
 *
 * `latencyMs` and `statusCode` stay nullable, because they genuinely are:
 * the collector writes `latency_ms` as NULL (it is not measured), and
 * `statusCodeForRow` returns NULL when LiteLLM reports "failure" without
 * saying how. `null` is the honest answer; a 0 or a guessed 500 is not.
 */
export interface UsageRowView {
  id: number;
  occurredAt: string;
  billingPeriod: string;
  model: string;
  route: string;
  apiKeyId: string | null;
  keyName: string | null;
  memberUserId: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  cacheReadTokens: number;
  latencyMs: number | null;
  statusCode: number | null;
  costUpstreamUsd: number;
  costCustomerUsd: number;
  /** 1 for a counted prompt (200 inference), 0 otherwise. Migration 0020. */
  promptCount: number;
  /**
   * This row's quota cost, computed by the server with the same weighting the
   * wall enforces. The UI used to add the five raw columns itself, which
   * reproduced the OLD formula and made a page disagree with its own header.
   */
  blendedTokens: number;
}

export interface UsageHistoryQuery {
  from?: string;
  to?: string;
  /**
   * Exact alias match — `fast` / `smart` / `frontier`. These are the only
   * names the gateway serves; upstream model ids are never recorded here.
   */
  model?: string;
  /** A single key, for the "show me this key's traffic" affordance. */
  apiKeyId?: string;
  page?: number;
  pageSize?: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function usageHistory(
  organizationId: string,
  query: UsageHistoryQuery,
): Promise<{
  rows: UsageRowView[];
  total: number;
  page: number;
  pageSize: number;
  /** Aggregates over the same filter as `rows`. */
  totals: {
    requests: number;
    prompts: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    /** Blended tokens (input + output + cache writes + cache reads). 0023. */
    blendedTokens: number;
    costCustomerUsd: number;
    costUpstreamUsd: number;
  };
}> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 50));

  const conditions: SQL[] = [sql`u.organization_id = ${organizationId}::uuid`];

  if (query.from) {
    const from = new Date(query.from);
    if (!Number.isNaN(from.getTime())) {
      conditions.push(sql`u.occurred_at >= ${from.toISOString()}::timestamptz`);
    }
  }
  if (query.to) {
    const to = new Date(query.to);
    if (!Number.isNaN(to.getTime())) {
      conditions.push(sql`u.occurred_at <= ${to.toISOString()}::timestamptz`);
    }
  }
  if (query.model) {
    conditions.push(sql`u.model = ${query.model}`);
  }
  if (query.apiKeyId) {
    // Validated before it reaches the query: a garbage id must be an
    // empty result, never a database error surfaced as a 500.
    if (!UUID_RE.test(query.apiKeyId)) {
      return {
        rows: [],
        total: 0,
        page,
        pageSize,
        totals: {
          requests: 0,
          prompts: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          blendedTokens: 0,
          costCustomerUsd: 0,
          costUpstreamUsd: 0,
        },
      };
    }
    conditions.push(sql`u.api_key_id = ${query.apiKeyId}::uuid`);
  }

  const where = sql.join(conditions, sql` AND `);

  const [rawRows, countRow, aggRow] = await Promise.all([
    db.execute(sql`
      SELECT u.id,
             u.occurred_at,
             u.billing_period,
             u.model,
             u.route,
             u.api_key_id,
             k.name            AS key_name,
             u.member_user_id,
             u.input_tokens,
             u.output_tokens,
             u.cache_write_5m_tokens,
             u.cache_write_1h_tokens,
             u.cache_read_tokens,
             u.latency_ms,
             u.status_code,
             u.cost_upstream_usd,
             u.cost_customer_usd,
             u.prompt_count,
             (${sql.raw(BILLABLE_TOKEN_COLUMNS)})::bigint AS blended_tokens
        FROM usage_records u
        LEFT JOIN api_keys k ON k.id = u.api_key_id
       WHERE ${where}
       ORDER BY u.occurred_at DESC, u.id DESC
       LIMIT ${pageSize}
       OFFSET ${(page - 1) * pageSize}
    `) as Promise<
      {
        id: number;
        occurred_at: Date;
        billing_period: Date | string;
        model: string;
        route: string;
        api_key_id: string | null;
        key_name: string | null;
        member_user_id: string | null;
        input_tokens: number | null;
        output_tokens: number | null;
        cache_write_5m_tokens: number | null;
        cache_write_1h_tokens: number | null;
        cache_read_tokens: number | null;
        latency_ms: number | null;
        status_code: number | null;
        cost_upstream_usd: string | null;
        cost_customer_usd: string | null;
        blended_tokens: string | number | null;
        prompt_count: number | null;
      }[]
    >,
    db.execute(sql`
      SELECT count(*)::int AS n FROM usage_records u WHERE ${where}
    `) as Promise<{ n: number }[]>,

    // Totals for the SAME filter as the rows.
    //
    // Without this the Usage page's summary cards have to be computed in
    // the browser from the current page of rows — which makes "1,284
    // requests" mean "the 50 rows on screen", or forces the cards to come
    // from a different endpoint and disagree with the table. One extra
    // aggregate over the same WHERE is cheaper than either.
    //
    // Latency is deliberately absent: `latency_ms` is written NULL by the
    // collector (it is not measured), so an average over it would be a
    // fabricated number with a real-looking unit.
    db.execute(sql`
      SELECT count(*)::int                              AS requests,
             coalesce(sum(u.prompt_count), 0)::int        AS prompts,
             coalesce(sum(u.input_tokens), 0)::bigint     AS input_tokens,
             coalesce(sum(u.output_tokens), 0)::bigint    AS output_tokens,
             coalesce(sum(u.cache_read_tokens), 0)::bigint AS cache_read_tokens,
             coalesce(sum(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS blended_tokens,
             coalesce(sum(u.cost_customer_usd), 0)        AS cost_customer,
             coalesce(sum(u.cost_upstream_usd), 0)        AS cost_upstream
        FROM usage_records u
       WHERE ${where}
    `) as Promise<{
      requests: number;
      prompts: number;
      input_tokens: string;
      output_tokens: string;
      cache_read_tokens: string;
      blended_tokens: string;
      cost_customer: string;
      cost_upstream: string;
    }[]>,
  ]);

  const agg = aggRow[0];

  const rows: UsageRowView[] = rawRows.map((r) => ({
    id: Number(r.id),
    occurredAt:
      r.occurred_at instanceof Date
        ? r.occurred_at.toISOString()
        : new Date(String(r.occurred_at)).toISOString(),
    billingPeriod:
      r.billing_period instanceof Date
        ? r.billing_period.toISOString().slice(0, 10)
        : String(r.billing_period).slice(0, 10),
    model: r.model,
    route: r.route,
    apiKeyId: r.api_key_id,
    keyName: r.key_name,
    memberUserId: r.member_user_id,
    inputTokens: Number(r.input_tokens ?? 0),
    outputTokens: Number(r.output_tokens ?? 0),
    cacheWrite5mTokens: Number(r.cache_write_5m_tokens ?? 0),
    cacheWrite1hTokens: Number(r.cache_write_1h_tokens ?? 0),
    cacheReadTokens: Number(r.cache_read_tokens ?? 0),
    latencyMs: r.latency_ms === null ? null : Number(r.latency_ms),
    statusCode: r.status_code === null ? null : Number(r.status_code),
    costUpstreamUsd: Number(r.cost_upstream_usd ?? 0),
    costCustomerUsd: Number(r.cost_customer_usd ?? 0),
    promptCount: Number(r.prompt_count ?? 0),
    blendedTokens: Number(r.blended_tokens ?? 0),
  }));

  return {
    rows,
    total: Number(countRow[0]?.n ?? 0),
    page,
    pageSize,
    totals: {
      requests: Number(agg?.requests ?? 0),
      prompts: Number((agg as unknown as { prompts?: number })?.prompts ?? 0),
      inputTokens: Number(agg?.input_tokens ?? 0),
      outputTokens: Number(agg?.output_tokens ?? 0),
      cacheReadTokens: Number(agg?.cache_read_tokens ?? 0),
      blendedTokens: Number(agg?.blended_tokens ?? 0),
      costCustomerUsd: Number(agg?.cost_customer ?? 0),
      costUpstreamUsd: Number(agg?.cost_upstream ?? 0),
    },
  };
}

// ───────────────────────────────────────────────────────────────────────
//  usageHistorySeries — the real, dense, server-bucketed series
// ───────────────────────────────────────────────────────────────────────

export type UsageBucket = 'day' | 'hour';

export interface UsageSeriesPoint {
  /** Bucket start, ISO-8601 UTC. */
  bucket: string;
  requests: number;
  prompts: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  /** Blended tokens (input + output + cache writes + cache reads). 0023. */
  blendedTokens: number;
  costCustomerUsd: number;
  costUpstreamUsd: number;
}

export interface UsageSeriesQuery {
  bucket?: UsageBucket;
  from?: string;
  to?: string;
  model?: string;
  apiKeyId?: string;
}

export interface UsageSeries {
  bucket: UsageBucket;
  /** The resolved window, ISO-8601 UTC, aligned to bucket boundaries. */
  from: string;
  to: string;
  /** Dense: one point per bucket in [from, to], zero where there was no traffic. */
  points: UsageSeriesPoint[];
  totals: {
    requests: number;
    prompts: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    blendedTokens: number;
    costCustomerUsd: number;
    costUpstreamUsd: number;
  };
}

/** Hard cap on returned points, so `bucket=hour` cannot request a year. */
export const MAX_SERIES_POINTS = 1000;
/** Default window when the caller sends none: the last 30 days, by day. */
export const DEFAULT_SERIES_DAYS = 30;

function truncUtcToBucket(d: Date, bucket: UsageBucket): Date {
  const x = new Date(d.getTime());
  x.setUTCMinutes(0, 0, 0);
  if (bucket === 'day') x.setUTCHours(0, 0, 0);
  return x;
}

/**
 * A real bucketed series over the caller's ledger.
 *
 * WHY THIS EXISTS. The dashboard chart used to bucket the 25 rows of ONE
 * page client-side and print the min/max of that page as a "date range".
 * It could never show more than a page of days, and a quiet day simply did
 * not appear — the chart drew a lie by omission with no error.
 *
 * Two rules make it honest:
 *   1. The series is DENSE. Every bucket between `from` and `to` is present;
 *      a day with no traffic is an explicit zero, not a missing point.
 *   2. The window and the filters are the SAME ones `/api/usage` uses, so
 *      the chart and the table can never describe different data.
 *
 * `generate_series` is the density mechanism: it emits the bucket spine in
 * Postgres and LEFT JOINs the traffic onto it, so the zero-fill is a
 * database fact rather than client arithmetic.
 */
export async function usageHistorySeries(
  organizationId: string,
  query: UsageSeriesQuery,
): Promise<UsageSeries | { error: 'range_too_large' }> {
  const bucket: UsageBucket = query.bucket === 'hour' ? 'hour' : 'day';

  const now = new Date();
  const to = truncUtcToBucket(query.to ? new Date(query.to) : now, bucket);
  const from = truncUtcToBucket(
    query.from ? new Date(query.from) : new Date(now.getTime() - DEFAULT_SERIES_DAYS * 86_400_000),
    bucket,
  );

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    return { error: 'range_too_large' };
  }

  const stepMs = bucket === 'hour' ? 3_600_000 : 86_400_000;
  const pointCount = Math.floor((to.getTime() - from.getTime()) / stepMs) + 1;
  if (pointCount > MAX_SERIES_POINTS) {
    // An hour-bucketed year is 8760 points; refuse rather than truncate,
    // because a silent cut-off is the same lie the old chart told.
    return { error: 'range_too_large' };
  }

  const conditions: SQL[] = [sql`u.organization_id = ${organizationId}::uuid`];
  if (query.model) conditions.push(sql`u.model = ${query.model}`);
  if (query.apiKeyId && UUID_RE.test(query.apiKeyId)) {
    conditions.push(sql`u.api_key_id = ${query.apiKeyId}::uuid`);
  }
  const where = sql.join(conditions, sql` AND `);

  // date_trunc needs a literal unit, not a bound parameter (`date_trunc($1,…)`
  // is legal but the planner cannot use a bucket-aligned index); the value
  // is drawn from a closed set, never from user input.
  const unit = bucket === 'day' ? 'day' : 'hour';
  const step = bucket === 'day' ? '1 day' : '1 hour';

  const raw = (await db.execute(sql`
    WITH filtered AS (
      SELECT date_trunc(${unit}, u.occurred_at) AS bucket,
             u.prompt_count,
             u.input_tokens,
             u.fresh_input_tokens,
             u.output_tokens,
             u.cache_write_5m_tokens,
             u.cache_write_1h_tokens,
             u.cache_read_tokens,
             u.cost_customer_usd,
             u.cost_upstream_usd,
             -- MODEL_WEIGHT_SQL (inside BILLABLE_TOKEN_COLUMNS) branches on
             -- u.model, so the CTE has to carry it under that alias.
             u.model
        FROM usage_records u
       WHERE ${where}
    )
    SELECT gs AS bucket,
           count(u.bucket)::int                          AS requests,
           coalesce(sum(u.prompt_count), 0)::int          AS prompts,
           coalesce(sum(u.input_tokens), 0)::bigint      AS input_tokens,
           coalesce(sum(u.output_tokens), 0)::bigint     AS output_tokens,
           coalesce(sum(u.cache_read_tokens), 0)::bigint AS cache_read_tokens,
           coalesce(sum(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS blended_tokens,
           coalesce(sum(u.cost_customer_usd), 0)         AS cost_customer,
           coalesce(sum(u.cost_upstream_usd), 0)         AS cost_upstream
      FROM generate_series(${from.toISOString()}::timestamptz,
                           ${to.toISOString()}::timestamptz,
                           ${step}::interval) AS gs
      LEFT JOIN filtered u ON u.bucket = gs
     GROUP BY gs
     ORDER BY gs
  `)) as unknown as {
    bucket: Date | string;
    requests: number;
    prompts: number;
    input_tokens: string;
    output_tokens: string;
    cache_read_tokens: string;
    blended_tokens: string;
    cost_customer: string;
    cost_upstream: string;
  }[];

  const points: UsageSeriesPoint[] = raw.map((r) => ({
    bucket:
      r.bucket instanceof Date
        ? r.bucket.toISOString()
        : new Date(String(r.bucket)).toISOString(),
    requests: Number(r.requests ?? 0),
    prompts: Number((r as unknown as { prompts?: number }).prompts ?? 0),
    inputTokens: Number(r.input_tokens ?? 0),
    outputTokens: Number(r.output_tokens ?? 0),
    cacheReadTokens: Number(r.cache_read_tokens ?? 0),
    blendedTokens: Number(r.blended_tokens ?? 0),
    costCustomerUsd: Number(r.cost_customer ?? 0),
    costUpstreamUsd: Number(r.cost_upstream ?? 0),
  }));

  return {
    bucket,
    from: from.toISOString(),
    to: to.toISOString(),
    points,
    totals: points.reduce(
      (acc, p) => ({
        requests: acc.requests + p.requests,
        prompts: acc.prompts + p.prompts,
        inputTokens: acc.inputTokens + p.inputTokens,
        outputTokens: acc.outputTokens + p.outputTokens,
        cacheReadTokens: acc.cacheReadTokens + p.cacheReadTokens,
        blendedTokens: acc.blendedTokens + p.blendedTokens,
        costCustomerUsd: acc.costCustomerUsd + p.costCustomerUsd,
        costUpstreamUsd: acc.costUpstreamUsd + p.costUpstreamUsd,
      }),
      {
        requests: 0,
        prompts: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        blendedTokens: 0,
        costCustomerUsd: 0,
        costUpstreamUsd: 0,
      },
    ),
  };
}

/**
 * Per-model aggregate over the SAME filter as `/api/usage` — the "By model"
 * tab's real answer (dashboard UX plan, Phase 2).
 *
 * WHY THIS IS A ROUTE AND NOT CLIENT ARITHMETIC. The By-model tab summed
 * the visible page of 25 rows and said so in a hint ("counts this page
 * only"). That is the one tab a customer opens to find out where their pool
 * went, and it could be wrong by orders of magnitude — 25 rows out of
 * 40,000. The database has to answer it.
 *
 * ORDERING IS BY QUOTA COST, not raw tokens: a frontier token costs the pool
 * fifteen times a fast token (MODEL_WEIGHT_SQL), so "which model ate my
 * allowance" is answered by `blended_tokens`, and sorting by raw rows would
 * point at whichever alias had the most traffic.
 *
 * The filter is built by `usageFilterFor`, the same function the table and
 * the CSV use — a second WHERE is how an export and its screen disagree.
 */
export interface UsageByModelRow {
  model: string;
  requests: number;
  blendedTokens: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  costCustomerUsd: number;
}

export async function usageByModel(
  organizationId: string,
  query: Omit<UsageHistoryQuery, 'page' | 'pageSize'>,
): Promise<{ rows: UsageByModelRow[]; total: number }> {
  const conditions: SQL[] = [sql`u.organization_id = ${organizationId}::uuid`];

  if (query.from) {
    const from = new Date(query.from);
    if (!Number.isNaN(from.getTime())) {
      conditions.push(sql`u.occurred_at >= ${from.toISOString()}::timestamptz`);
    }
  }
  if (query.to) {
    const to = new Date(query.to);
    if (!Number.isNaN(to.getTime())) {
      conditions.push(sql`u.occurred_at <= ${to.toISOString()}::timestamptz`);
    }
  }
  if (query.model) conditions.push(sql`u.model = ${query.model}`);
  if (query.apiKeyId) {
    // Same rule as `usageHistory`: a malformed id is an empty result, never
    // a database error surfaced as a 500.
    if (!UUID_RE.test(query.apiKeyId)) return { rows: [], total: 0 };
    conditions.push(sql`u.api_key_id = ${query.apiKeyId}::uuid`);
  }

  const where = sql.join(conditions, sql` AND `);

  const raw = (await db.execute(sql`
    SELECT u.model,
           count(*)::int                                 AS requests,
           coalesce(sum(${sql.raw(BILLABLE_TOKEN_COLUMNS)}), 0)::bigint AS blended_tokens,
           coalesce(sum(u.input_tokens), 0)::bigint      AS input_tokens,
           coalesce(sum(u.output_tokens), 0)::bigint     AS output_tokens,
           coalesce(sum(u.cache_read_tokens), 0)::bigint AS cache_read_tokens,
           coalesce(sum(u.cost_customer_usd), 0)         AS cost_customer
      FROM usage_records u
     WHERE ${where}
     GROUP BY u.model
     ORDER BY blended_tokens DESC, u.model
  `)) as unknown as {
    model: string;
    requests: number;
    blended_tokens: string;
    input_tokens: string;
    output_tokens: string;
    cache_read_tokens: string;
    cost_customer: string;
  }[];

  const rows: UsageByModelRow[] = raw.map((r) => ({
    model: r.model,
    requests: Number(r.requests ?? 0),
    blendedTokens: Number(r.blended_tokens ?? 0),
    inputTokens: Number(r.input_tokens ?? 0),
    outputTokens: Number(r.output_tokens ?? 0),
    cacheReadTokens: Number(r.cache_read_tokens ?? 0),
    costCustomerUsd: Number(r.cost_customer ?? 0),
  }));

  return { rows, total: rows.reduce((n, r) => n + r.requests, 0) };
}
