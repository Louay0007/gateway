/**
 * Start a new account's free trial, automatically, on first use.
 *
 * WHY THIS EXISTS. Every marketing surface promised "a 3-day trial, no
 * card". The product did not keep that promise: sign-up created an org with
 * no subscription and no entitlement, the only route to the trial was a promo
 * code that appeared on no public page, and a brand-new visitor's first screen
 * was "Choose a plan". A trial nobody can reach is a worse claim than no
 * trial, because it costs a warm lead and their goodwill.
 *
 * This is the same redemption the code path performs — `trialing` on the
 * hidden `trial` plan, an entitlement sync so the gateway limits take effect
 * immediately — with three deliberate differences:
 *
 *   1. It takes the trial length from `plans.trial_days` (0061 sets 3), not
 *      from a promo code's own window. A trial started by signing up is not
 *      a campaign, so a campaign's expiry must not be able to shorten it.
 *   2. It never overwrites a subscription. A customer who already has a paid
 *      or trialing row is left completely alone; the caller only invokes this
 *      for an org it has just created.
 *   3. Failure is non-fatal. The account still works and lands on the
 *      paywall, which is exactly the behaviour before this existed. Throwing
 *      here would turn a trial misconfiguration into a sign-up outage.
 */

import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { plans, subscriptions } from '@/db/schema';
import { syncOrganizationEntitlements } from '@/lib/entitlements/sync';
import { log } from '@/lib/log';

export interface AutoTrialResult {
  started: boolean;
  expiresAt?: string;
  reason?: string;
}

/**
 * Start the trial for a BRAND-NEW organization.
 *
 * Idempotent by the subscription check rather than by a marker: an org holds
 * exactly one subscription row, so a second call finds it and does nothing.
 */
export async function startSignupTrial(organizationId: string): Promise<AutoTrialResult> {
  try {
    const [existing] = await db
      .select({ id: subscriptions.id, status: subscriptions.status })
      .from(subscriptions)
      .where(eq(subscriptions.organizationId, organizationId))
      .limit(1);

    if (existing) {
      // Not an error: a returning account, or a race with a checkout that
      // already created the row. Either way the trial must not replace it.
      return { started: false, reason: `existing_subscription:${existing.status}` };
    }

    const [trialPlan] = await db
      .select()
      .from(plans)
      .where(eq(plans.code, 'trial'))
      .limit(1);

    if (!trialPlan) {
      log.error('auto-trial: the trial plan is missing from the catalog');
      return { started: false, reason: 'trial_plan_missing' };
    }

    const days = Number(trialPlan.trialDays ?? 0);
    if (!Number.isFinite(days) || days <= 0) {
      // A plan row that states no trial length means no trial, not a
      // zero-day subscription that reads as active.
      return { started: false, reason: 'trial_days_not_configured' };
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    // `onConflictDoNothing` on the one-live-subscription index: two requests
    // racing on a fresh account must produce one row, and the loser simply
    // reports that nothing was started.
    const inserted = await db
      .insert(subscriptions)
      .values({
        organizationId,
        planId: trialPlan.id,
        status: 'trialing',
        currentPeriodStart: now,
        currentPeriodEnd: expiresAt,
        trialEnd: expiresAt,
        // Measured over the period, like every other plan (0038).
        dailyQuota: false,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: subscriptions.id });

    if (!inserted.length) {
      return { started: false, reason: 'race_lost' };
    }

    // Push the trial's limits to the gateway. Non-fatal for the same reason
    // provisioning's team creation is: the customer exists either way, and
    // the hourly reconcile is the backstop that will finish the job.
    const sync = await syncOrganizationEntitlements(organizationId, 'trial:signup');
    if (!sync.ok) {
      log.error('auto-trial: entitlement sync failed', {
        organizationId,
        error: sync.error ?? 'unknown',
      });
    }

    log.info('auto-trial: started', { organizationId, days, expiresAt: expiresAt.toISOString() });
    return { started: true, expiresAt: expiresAt.toISOString() };
  } catch (e) {
    // Never let a trial failure break sign-up. The account works and sits at
    // the paywall, which is the behaviour before this file existed.
    log.error('auto-trial: failed', {
      organizationId,
      error: e instanceof Error ? e.message : String(e),
    });
    return { started: false, reason: 'error' };
  }
}

/**
 * Whether this org may be given a signup trial — exported for the tests and
 * for a caller that wants to check before creating anything.
 *
 * The rule is the one the sign-up path relies on: an org with ANY subscription
 * row has already been decided, so it is not a new account.
 */
export async function isTrialEligible(organizationId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(subscriptions)
    .where(and(eq(subscriptions.organizationId, organizationId)));
  return Number(row?.n ?? 0) === 0;
}
