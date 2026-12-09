/**
 * GET /api/billing/payments — this account's payment history.
 *
 * TWO SOURCES, ONE LIST. The customer's money arrives by two routes and
 * neither source knows about the other:
 *
 *   transfer  `payments_d17` — a row we own, with the amount, the deadline
 *             and the verification state. Capped at the newest 24.
 *   card      `billing_events` leaves no per-org trail, so the record is the
 *             activation row `applyCallback()` writes to `audit_log`: the
 *             plan, the instant, and which rail took the money.
 *
 * THE CARD LANE CARRIES NO AMOUNT, DELIBERATELY. Dodo charges the product's
 * own price and the webhook does not send it back through a field we store,
 * so any number here would be a computation — and a computed invoice line
 * that disagrees with the card statement by a cent is worse than an honest
 * blank. The invoice itself lives at Dodo; this panel says what happened and
 * when, which is the question a customer actually has.
 *
 * Customer-safe projection. `payments_d17` also holds `ip`, `user_agent`,
 * `verified_by` and `flagged_review`; none of those are the customer's
 * business and the first two should never leave the server. What is
 * returned is what they already know plus what they are waiting on.
 *
 * Capped at the most recent 24 — a customer scrolling further back than a
 * couple of years of subscriptions is not a case this needs to serve.
 * `pending_payment` and `expired` rows ARE included: a customer needs to see
 * that their payment window elapsed, and that is precisely when they most
 * want to look.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { requireActiveOrg } from '@/lib/auth/authorize';
import { errorResponse } from '@/lib/api/errors';
import { formatTndMillimes } from '@/lib/billing/d17-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIMIT = 24;

export interface PaymentHistoryItem {
  id: string;
  rail: 'transfer' | 'card';
  planCode: string | null;
  planName: string;
  /** TND millimes — the amount the customer actually transferred. Null on card. */
  amountMillimes: number | null;
  amount: string | null;
  /** The USD price the TND figure was derived from, for reconciliation. */
  usdAmountCents: number | null;
  status: string;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  /** Transfer deadline. Null on card — a card charge has no window. */
  expiresAt: string | null;
  rejectReason: string | null;
  flaggedReview: boolean;
}

interface RawRow {
  id: string;
  rail: string;
  plan_code: string | null;
  plan_name: string | null;
  amount_millimes: number | null;
  usd_amount_cents: number | null;
  status: string;
  submitted_at: Date | string | null;
  verified_at: Date | string | null;
  created_at: Date | string;
  expires_at: Date | string | null;
  reject_reason: string | null;
  flagged_review: boolean;
}

const iso = (v: Date | string | null): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

export async function GET(): Promise<Response> {
  try {
    const ctx = await requireActiveOrg();

    // One query, two lanes. The transfer lane joins the subscription for the
    // plan, because `payments_d17` has no plan_id of its own: joining
    // `plans` straight onto `subscription_id` would match a uuid that is not
    // a plan id. The card lane reads the plan code off the activation row
    // (`after->>'planCode'`) and falls back to that code for a name when the
    // plan has since been retired.
    const rows = (await db.execute(sql`
      SELECT p.id::text                         AS id,
             'transfer'                         AS rail,
             pl.code                            AS plan_code,
             pl.name                            AS plan_name,
             p.amount_millimes                   AS amount_millimes,
             p.usd_amount_cents                  AS usd_amount_cents,
             p.status::text                      AS status,
             p.submitted_at,
             p.verified_at,
             p.created_at,
             p.expires_at,
             p.reject_reason,
             p.flagged_review
        FROM payments_d17 p
        JOIN subscriptions s ON s.id = p.subscription_id
        JOIN plans pl        ON pl.id = s.plan_id
       WHERE p.organization_id = ${ctx.orgId}

      UNION ALL

      SELECT a.id::text                                  AS id,
             'card'                                      AS rail,
             a.after->>'planCode'                        AS plan_code,
             COALESCE(pl.name, a.after->>'planCode', 'Subscription') AS plan_name,
             NULL::int                                   AS amount_millimes,
             NULL::int                                   AS usd_amount_cents,
             'paid'                                      AS status,
             NULL::timestamptz                           AS submitted_at,
             a.created_at                                AS verified_at,
             a.created_at                                AS created_at,
             NULL::timestamptz                           AS expires_at,
             NULL::text                                  AS reject_reason,
             FALSE                                       AS flagged_review
        FROM audit_log a
        LEFT JOIN plans pl ON pl.code = a.after->>'planCode'
       WHERE a.organization_id = ${ctx.orgId}
         -- planCode in the after payload is what separates a state transition
         -- from a grant or a plan change, which write their own action names.
         AND a.action = 'subscription.subscription.activated'
         AND a.after->>'planCode' IS NOT NULL
         -- The manual rail already appears above with its own amount and
         -- state; re-listing its approvals would double every transfer.
         AND COALESCE(a.after->>'provider', '') <> 'd17'

       ORDER BY created_at DESC
       LIMIT ${LIMIT}
    `)) as unknown as RawRow[];

    const payments: PaymentHistoryItem[] = rows.map((r) => ({
      id: r.id,
      rail: r.rail === 'card' ? 'card' : 'transfer',
      planCode: r.plan_code,
      planName: r.plan_name ?? 'Subscription',
      amountMillimes: r.amount_millimes === null ? null : Number(r.amount_millimes),
      amount: r.amount_millimes === null ? null : formatTndMillimes(Number(r.amount_millimes)),
      usdAmountCents: r.usd_amount_cents === null ? null : Number(r.usd_amount_cents),
      status: r.status,
      submittedAt: iso(r.submitted_at),
      verifiedAt: iso(r.verified_at),
      createdAt: iso(r.created_at) ?? new Date(0).toISOString(),
      expiresAt: iso(r.expires_at),
      rejectReason: r.reject_reason,
      flaggedReview: Boolean(r.flagged_review),
    }));

    return Response.json({ payments });
  } catch (e) {
    return errorResponse(e);
  }
}
