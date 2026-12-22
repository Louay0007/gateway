/**
 * GET /api/billing/payments — this account's payment history.
 *
 * There is no self-serve checkout or payment processor webhook left. Paid
 * plans are agreed over WhatsApp and activated by staff, so the record is the
 * activation row in `audit_log` — the plan and the instant. No amount is stored
 * here because the payment was arranged in the conversation; the invoice panel
 * holds the documents we issued.
 *
 * Customer-safe projection: the payload is the customer's own org only, and
 * every query is scoped by `ctx.orgId`.
 *
 * Capped at the most recent 24 — a customer scrolling further back than a
 * couple of years of subscriptions is not a case this needs to serve.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { requireActiveOrg } from '@/lib/auth/authorize';
import { errorResponse } from '@/lib/api/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LIMIT = 24;

export interface PaymentHistoryItem {
  id: string;
  rail: string;
  planCode: string | null;
  planName: string;
  /** TND millimes. Null because payment was arranged over WhatsApp. */
  amountMillimes: number | null;
  amount: string | null;
  /** The USD price the charge was based on, for reconciliation. */
  usdAmountCents: number | null;
  status: string;
  submittedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  expiresAt: string | null;
  rejectReason: string | null;
  flaggedReview: boolean;
}

interface RawRow {
  id: string;
  plan_code: string | null;
  plan_name: string | null;
  usd_amount_cents: number | null;
  status: string;
  verified_at: Date | string | null;
  created_at: Date | string;
}

const iso = (v: Date | string | null): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

export async function GET(): Promise<Response> {
  try {
    const ctx = await requireActiveOrg();

    // Reads the plan code off the activation row and falls back to that code
    // for a name when the plan has since been retired.
    const rows = (await db.execute(sql`
      SELECT a.id::text                                  AS id,
             a.after->>'planCode'                        AS plan_code,
             COALESCE(pl.name, a.after->>'planCode', 'Subscription') AS plan_name,
             NULL::int                                   AS usd_amount_cents,
             'paid'                                      AS status,
             a.created_at                                AS verified_at,
             a.created_at                                AS created_at
        FROM audit_log a
        LEFT JOIN plans pl ON pl.code = a.after->>'planCode'
       WHERE a.organization_id = ${ctx.orgId}
         -- planCode in the after payload is what separates a state transition
         -- from a grant or a plan change, which write their own action names.
         AND a.action IN ('subscription.subscription.activated', 'subscription.admin_granted')
         AND a.after->>'planCode' IS NOT NULL
       ORDER BY a.created_at DESC
       LIMIT ${LIMIT}
    `)) as unknown as RawRow[];

    const payments: PaymentHistoryItem[] = rows.map((r) => ({
      id: r.id,
      rail: 'manual',
      planCode: r.plan_code,
      planName: r.plan_name ?? 'Subscription',
      amountMillimes: null,
      amount: null,
      usdAmountCents: r.usd_amount_cents === null ? null : Number(r.usd_amount_cents),
      status: r.status,
      submittedAt: null,
      verifiedAt: iso(r.verified_at),
      createdAt: iso(r.created_at) ?? new Date(0).toISOString(),
      expiresAt: null,
      rejectReason: null,
      flaggedReview: false,
    }));

    return Response.json({ payments });
  } catch (e) {
    return errorResponse(e);
  }
}
