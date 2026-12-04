/**
 * reconcile_dodo — the backstop for a Dodo webhook that never arrived.
 *
 * WHY A JOB AND NOT JUST THE WEBHOOK. The webhook is the happy path: Dodo
 * POSTs, `applyCallback` activates. When the POST fails to reach us — a
 * retired endpoint host, a 502, a firewall drop — the money still moved and
 * the customer is left on `incomplete`, which reads as "I paid and nothing
 * happened" (the bug this job was written after). A hosted checkout returns
 * the browser to us, but a return URL is not proof of payment and must never
 * be treated as one; only Dodo's own record is.
 *
 * WHAT IT DOES. Ask Dodo for every subscription it considers `active`, and
 * for each whose local row is not already active, feed a synthetic
 * `subscription.activated` through `applyCallback` — the exact path the
 * webhook uses, including `billing_events` dedupe. Two consequences fall out
 * of reusing that path rather than writing status directly:
 *
 *   - a real webhook arriving in the same window cannot double-activate; the
 *     synthetic id and the webhook's id are both claimed once, and the period
 *     roll-forward is idempotent for an already-active row;
 *   - the entitlement push to the gateway, the audit row and the plan
 *     validation all happen exactly as they do for a live payment.
 *
 * It NEVER cancels or downgrades: a subscription that is active locally but
 * not at Dodo is left for `expire_subscriptions`, whose grace rules are the
 * only place that decision belongs. This job only fixes "paid but not
 * provisioned", the direction where inaction costs the customer.
 *
 * The synthetic id is `reconcile:<subscription_id>` (not a timestamp), so a
 * second run inside the same outage is a no-op against `billing_events`,
 * while a re-run after a NEW period would carry a new next_billing_date and a
 * distinct id — a renewal is provisioned again, not swallowed.
 */
import { db } from '@/db';
import { subscriptions } from '@/db/schema';
import { and, eq, inArray } from 'drizzle-orm';

import { applyCallback } from '@/lib/billing';
import { listDodoSubscriptions } from '@/lib/billing/dodo';
import { log } from '@/lib/log';

/** Statuses that already mean "the customer has what they paid for". */
const ALREADY_ACTIVE = ['active', 'past_due', 'paused', 'trialing'] as const;

export async function reconcileDodo(): Promise<{
  scanned: number;
  activated: number;
  skipped: number;
  failed: number;
}> {
  const remote = await listDodoSubscriptions();
  const activeRemote = remote.filter((s) => s.status === 'active' && s.organizationId);

  // One query for every local row these correspond to, keyed by id.
  const localIds = activeRemote
    .map((s) => s.localSubscriptionId)
    .filter((v): v is string => Boolean(v));

  const localRows = localIds.length
    ? await db
        .select({
          id: subscriptions.id,
          status: subscriptions.status,
          periodEnd: subscriptions.currentPeriodEnd,
          providerSubscriptionId: subscriptions.providerSubscriptionId,
        })
        .from(subscriptions)
        .where(inArray(subscriptions.id, localIds))
    : [];

  const byId = new Map(localRows.map((r) => [r.id, r]));

  let activated = 0;
  let skipped = 0;
  let failed = 0;

  for (const sub of activeRemote) {
    const localId = sub.localSubscriptionId;
    // No metadata subscription_id: the checkout predates this flow or was
    // made by hand. Log once; there is no safe row to attach it to.
    if (!localId) {
      log.warn('reconcile_dodo: active subscription with no local id', {
        dodoSubscriptionId: sub.subscriptionId,
      });
      skipped++;
      continue;
    }
    const local = byId.get(localId);
    if (!local) {
      log.warn('reconcile_dodo: active subscription points at a missing row', {
        dodoSubscriptionId: sub.subscriptionId,
        localSubscriptionId: localId,
      });
      skipped++;
      continue;
    }

    // Already provisioned. A renewal shows up here too: the row is active but
    // its period end is behind the new one Dodo reports. Only then do we
    // replay activation, so an hourly pass over a steady customer is silent.
    const periodBehind =
      !local.periodEnd || (sub.periodEnd && new Date(sub.periodEnd) > new Date(local.periodEnd));
    if (
      (ALREADY_ACTIVE as readonly string[]).includes(local.status) &&
      !periodBehind
    ) {
      skipped++;
      continue;
    }

    try {
      const result = await applyCallback({
        // Deterministic per (subscription, period): the same outage re-run
        // dedupes, a genuine renewal does not.
        id: `reconcile:${sub.subscriptionId}:${sub.periodEnd ?? 'none'}`,
        kind: 'subscription.activated',
        providerReference: `dodo-${sub.subscriptionId}`,
        organizationId: sub.organizationId as string,
        periodEnd: sub.periodEnd ?? undefined,
      });
      if (result.applied) activated++;
      else skipped++;
    } catch (e) {
      failed++;
      log.error('reconcile_dodo: activation failed', {
        dodoSubscriptionId: sub.subscriptionId,
        localSubscriptionId: localId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return { scanned: remote.length, activated, skipped, failed };
}
