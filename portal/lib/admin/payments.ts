/**
 * Payments — every subscription activation the platform recorded.
 *
 * There is no live payment processor or webhook in the portal: paid plans
 * are agreed over WhatsApp and activated by staff with `grantPlan`. The card
 * rail was deleted on 2026-12-17 and the dev simulator followed it, so
 * the database holds no charge amounts. This module reads the audit trail of
 * recorded activations, plus any historical unprocessed webhook events for
 * legacy reference.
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
 * THE SOURCE IS THE AUDIT LOG: a staff grant writes one
 * `subscription.admin_granted` row, and older activations are recorded as
 * `subscription.subscription.activated`. This is the durable per-org record;
 * the money itself was agreed in the WhatsApp conversation.
 *
 * A redeemed activation code (0073) writes `subscription.admin_granted`
 * with `after.via = 'activation_code'`; the COALESCE below reports it as
 * its own rail instead of hiding it behind 'manual', without inventing an
 * amount (there is none stored anywhere).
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
           COALESCE(a.after->>'via', a.after->>'provider', 'manual') AS rail,
           a.created_at                                 AS activated_at
      FROM audit_log a
      LEFT JOIN organizations o ON o.id = a.organization_id
     WHERE a.action IN ('subscription.subscription.activated', 'subscription.admin_granted')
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
  /** Inferred from the id prefix: 'dev' | 'unknown'. */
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
 * Historical event ids carry a rail prefix, so the prefix is the only
 * provider marker the table stores — there is no provider column, and adding
 * one would mean backfilling rows we cannot classify. Prefixes from the
 * retired rails can still appear on historical events and are reported as
 * `unknown`, which is honest history rather than a bug.
 */
function providerOf(id: string): string {
  const prefix = id.split(':')[0]?.toLowerCase();
  return prefix === 'dev' ? prefix : 'unknown';
}

function iso(v: Date | string | null | undefined): string | null {
  return v == null ? null : new Date(v).toISOString();
}

export { iso };
