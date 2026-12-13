/**
 * Payments — card activations, and the webhook backlog.
 *
 * ONE RAIL SINCE 2026-12-13. The manual dinar rail (La Poste's D17 wallet)
 * wrote a row in `payments_d17` that we owned: amount, sender, authorization
 * number, a screenshot. That rail and its tables were deleted (migration 0070),
 * so there is no amount ledger left in this database to read.
 *
 * WHAT REPLACED IT. Dodo is a hosted checkout: we store the subscription and
 * one `billing_events` row per webhook, but **no amount and no receipt** —
 * those live at Dodo. So this module no longer offers "everything that moved
 * money"; it offers every activation we recorded, and every webhook that failed
 * to produce one. A merged "revenue" total would be arithmetic over data we do
 * not hold, which is exactly the mistake `lib/admin/financials.ts` refuses to
 * make when it keeps its four revenue concepts apart.
 *
 * `listFailedEvents` is the part NOTHING in the product could show before.
 * `billing_events` is written by `applyCallback()` and read by no screen at
 * all, so a webhook that failed five times was invisible: the subscription
 * simply never activated, and the customer was told to try again.
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';

// ───────────────────────────────────────────────────────────────────────
//  Card activations
// ───────────────────────────────────────────────────────────────────────

export interface CardPaymentRow {
  /** The `audit_log` row id — this is an event, not an invoice. */
  id: string;
  organizationId: string | null;
  organizationName: string | null;
  planCode: string | null;
  status: string;
  rail: string;
  activatedAt: string;
}

/**
 * Every subscription activation this platform recorded, newest first.
 *
 * THE SOURCE IS THE AUDIT LOG, and that is not a shortcut: `applyCallback()`
 * writes one `subscription.subscription.activated` row per successful
 * activation, carrying the plan code and the rail that sold it. It is the only
 * durable per-org record the card rail leaves, because Dodo holds the money
 * side.
 */
export async function listCardPaymentHistory(
  options: { limit?: number; organizationId?: string } = {},
): Promise<CardPaymentRow[]> {
  const limit = Math.min(200, Math.max(1, Math.floor(options.limit ?? 50)));

  const rows = (await db.execute(sql`
    SELECT a.id::text                                   AS id,
           a.organization_id::text                      AS organization_id,
           o.name                                       AS organization_name,
           a.after->>'planCode'                         AS plan_code,
           'active'                                     AS status,
           COALESCE(a.after->>'provider', 'card')       AS rail,
           a.created_at                                 AS activated_at
      FROM audit_log a
      LEFT JOIN organizations o ON o.id = a.organization_id
     WHERE a.action = 'subscription.subscription.activated'
       AND a.after->>'planCode' IS NOT NULL
       AND (${options.organizationId ?? null}::uuid IS NULL
            OR a.organization_id = ${options.organizationId ?? null}::uuid)
     ORDER BY a.created_at DESC
     LIMIT ${limit}
  `)) as unknown as {
    id: string;
    organization_id: string | null;
    organization_name: string | null;
    plan_code: string | null;
    status: string;
    rail: string;
    activated_at: Date | string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    organizationName: r.organization_name,
    planCode: r.plan_code,
    status: r.status,
    rail: r.rail,
    activatedAt: new Date(r.activated_at).toISOString(),
  }));
}

// ───────────────────────────────────────────────────────────────────────
//  Failed webhooks — the backlog nothing could see
// ───────────────────────────────────────────────────────────────────────

export interface BillingEventRow {
  id: string;
  /** Inferred from the id prefix: 'dodo' | 'dev' | 'unknown'. */
  provider: string;
  receivedAt: string;
  attempts: number;
  lastError: string | null;
  /** Hours since receipt — the number that says "how long has this been broken". */
  ageHours: number;
}

/**
 * Webhooks that never completed, worst first.
 *
 * `processed_at IS NULL` is the whole definition of "failed" — an event either
 * got processed or it did not, and `attempts` distinguishes "still retrying"
 * from "gave up". Ordered by attempts DESC so the one that has failed five
 * times outranks the one that arrived a minute ago and failed once.
 *
 * Bounded (default 50): this is a "look at the problem" list, not an export.
 */
export async function listFailedEvents(limit = 50): Promise<BillingEventRow[]> {
  const capped = Math.min(200, Math.max(1, Math.floor(limit)));

  const rows = (await db.execute(sql`
    SELECT id, received_at, attempts, last_error
      FROM billing_events
     WHERE processed_at IS NULL
     ORDER BY attempts DESC, received_at ASC
     LIMIT ${capped}
  `)) as unknown as {
    id: string;
    received_at: Date | string;
    attempts: number;
    last_error: string | null;
  }[];

  const now = Date.now();
  return rows.map((r) => ({
    id: r.id,
    provider: providerOf(r.id),
    receivedAt: new Date(r.received_at).toISOString(),
    attempts: Number(r.attempts),
    lastError: r.last_error,
    ageHours: Math.max(0, Math.round(((now - new Date(r.received_at).getTime()) / 3_600_000) * 10) / 10),
  }));
}

/**
 * Which rail sent this event.
 *
 * `applyCallback` uses a prefixed event id (`dodo:<id>`, `dev:<id>`), so the
 * prefix is the only provider marker the table stores — there is no provider
 * column, and adding one would mean backfilling rows we cannot classify.
 * An old `d17:` prefix can still appear on events received before 2026-12-13;
 * it is reported as `d17`, which is honest history rather than a bug.
 */
function providerOf(id: string): string {
  const prefix = id.split(':')[0]?.toLowerCase();
  return prefix && ['dodo', 'dev'].includes(prefix) ? prefix : 'unknown';
}

function iso(v: Date | string | null | undefined): string | null {
  return v == null ? null : new Date(v).toISOString();
}

export { iso };
