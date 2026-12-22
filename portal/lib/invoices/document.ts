/**
 * The pure half of invoicing: one paid payment row → the printed document.
 *
 * NO DATABASE IMPORT, on purpose. The mapper is the part that decides what a
 * customer's invoice says, so it must be testable without a Postgres (the
 * test environment has none). `data.ts` owns the queries and calls this.
 */

import type { InvoiceDocument } from './types';

export interface PaidPaymentRow {
  payment_id: string;
  organization_id: string;
  subscription_id: string | null;
  amount_millimes: number;
  currency?: string;
  usd_amount_cents: number | null;
  fx_rate?: string | number | null;
  authorization_number?: string | null;
  verified_at: Date | string | null;
  period_start: Date | string | null;
  period_end: Date | string | null;
  /** Fallback when the payment row carries no period (pre-0007, or a failed correction). */
  subscription_period_start?: Date | string | null;
  subscription_period_end?: Date | string | null;
  org_name: string;
  owner_name: string | null;
  owner_email: string | null;
  plan_code: string;
  plan_name: string;
  /** `activation_code` for a redeemed single-use code; null for staff grants. */
  via?: string | null;
  /** The activation code row id (never the plaintext — only the hash is stored). */
  code_id?: string | null;
  /** Last four characters of the code, for the printed reference. */
  code_hint?: string | null;
}

function iso(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/**
 * Pure: one paid payment row → the invoice as it will be printed.
 *
 * TVA is computed on the millimes and rounded to the nearest millime; the
 * migration's CHECK then proves `total = subtotal + vat` for every row, so a
 * rounding bug cannot ship a document whose own arithmetic is wrong.
 */
export function invoiceDocumentFor(
  row: PaidPaymentRow,
  seller: InvoiceDocument['seller'],
  vatRateBps: number,
  number: string,
  issuedAt: Date,
): InvoiceDocument {
  const subtotal = Math.max(0, Math.round(row.amount_millimes));
  const vat = Math.round((subtotal * vatRateBps) / 10_000);
  const fx = row.fx_rate == null ? null : Number(row.fx_rate);
  const isActivationCode = row.via === 'activation_code';

  return {
    number,
    issuedAt: issuedAt.toISOString(),
    currency: 'TND',
    seller,
    customer: {
      name: row.org_name,
      email: row.owner_email ?? undefined,
    },
    lines: [
      {
        description: isActivationCode
          ? `Abonnement ${row.plan_name} — code d'activation`
          : `Abonnement ${row.plan_name}`,
        // The payment's period is the one the customer paid for; the
        // subscription's is the same window and exists even when the
        // payment correction did not run.
        periodStart: iso(row.period_start ?? row.subscription_period_start),
        periodEnd: iso(row.period_end ?? row.subscription_period_end),
        quantity: 1,
        unitMillimes: subtotal,
        totalMillimes: subtotal,
      },
    ],
    subtotalMillimes: subtotal,
    vatRateBps,
    vatMillimes: vat,
    totalMillimes: subtotal + vat,
    usdAmountCents: row.usd_amount_cents,
    fxRate: fx !== null && Number.isFinite(fx) ? fx : null,
    payment: isActivationCode
      ? {
          method: "code d'activation (WhatsApp)",
          reference: row.code_hint
            ? `Code ZN-${String(row.plan_code ?? '').toUpperCase().slice(0, 3)}-****-${row.code_hint}`
            : row.code_id
              ? `Code d'activation ${row.code_id}`
              : undefined,
          rail: 'activation_code',
          status: 'paid',
          paidAt: iso(row.verified_at),
        }
      : {
          method: 'carte bancaire',
          reference: row.authorization_number ?? undefined,
          status: 'paid',
          paidAt: iso(row.verified_at),
        },
    note: isActivationCode
      ? "Payé par code d'activation acheté sur WhatsApp. Aucun prélèvement automatique ; l'abonnement ne se renouvelle pas."
      : undefined,
  };
}

/** `ZA-2026-000001` */
export function invoiceNumber(year: number, n: number): string {
  return `ZA-${year}-${String(n).padStart(6, '0')}`;
}
