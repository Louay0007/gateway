/**
 * Issuing and rendering invoices.
 *
 * ISSUE, THEN BUILD, in one job: a paid payment with no invoice row is
 * numbered and snapshotted; an issued row with no PDF is compiled. Both
 * halves are idempotent, so the job can run every fifteen minutes and a
 * restart costs nothing:
 *
 *   - `invoices.activation_event_id` is UNIQUE and the scan is NOT EXISTS,
 *   - the builder only reads rows whose `pdf` is still NULL.
 *
 * THE NUMBER AND THE ROW ARE ONE TRANSACTION. `invoice_counters` is
 * incremented inside `db.transaction`, so a failed insert leaves no gap in
 * the legal series. This relies on the job running once at a time, which the
 * runner's lock already guarantees; a manual CLI run beside a live job could
 * still interleave, and the counter's row lock serialises that too.
 *
 * THE DOCUMENT IS FROZEN AT ISSUE. Everything the PDF prints is copied into
 * `document` right now, from the org, owner, plan and payment as they are.
 * Re-rendering later reads that JSON, never the live tables.
 */

import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';

import { db } from '@/db';
import { log } from '@/lib/log';
import { compileInvoicePdf } from './build';
import { invoiceDocumentFor, invoiceNumber, type PaidPaymentRow } from './document';
import { loadTemplate } from './latex';
import { sellerFromEnv, vatRateBpsFromEnv } from './seller';
import type { InvoiceDocument } from './types';


/**
 * Activations that have no invoice yet.
 *
 * Activations are the only sales record left: paid plans are agreed over
 * WhatsApp and activated by staff (`subscription.admin_granted`), and the
 * retired card rail's rows (`subscription.subscription.activated`, before
 * 2026-12-17) are the same shape. So an invoice is built from the
 * ACTIVATION the audit trail recorded, at the plan's list prices — no
 * charged amount is stored anywhere. `fx_rate` is null: inventing a quoted
 * dinar figure would put a number on a legal document no payment supports.
 *
 * The `payment_id` parameter is retained (nullable, unused by the scan) so the
 * CLI's single-invoice mode keeps its signature. It now means "issue the one
 * pending invoice" when the scan is limited to one row.
 */
async function activationsWithoutInvoice(limit: number, paymentId?: string): Promise<PaidPaymentRow[]> {
  return (await db.execute(sql`
    SELECT a.id::text           AS payment_id,
           a.organization_id,
           s.id                 AS subscription_id,
           pl.price_cents       AS usd_amount_cents,
           COALESCE(pl.price_tnd_millimes, round(pl.price_cents * 3.1)::int) AS amount_millimes,
           a.created_at         AS verified_at,
           COALESCE(NULLIF(a.after->>'currentPeriodStart', '')::timestamptz, s.current_period_start) AS period_start,
           COALESCE(NULLIF(a.after->>'currentPeriodEnd', '')::timestamptz, s.current_period_end)   AS period_end,
           s.current_period_start AS subscription_period_start,
           s.current_period_end   AS subscription_period_end,
           o.name               AS org_name,
           u.name               AS owner_name,
           u.email              AS owner_email,
           pl.code              AS plan_code,
           pl.name              AS plan_name,
           a.after->>'via'      AS via,
           a.after->>'codeId'   AS code_id,
           COALESCE(ac.hint, a.after->>'hint') AS code_hint
      FROM audit_log a
      JOIN organizations o   ON o.id = a.organization_id
      JOIN plans pl          ON pl.code = a.after->>'planCode'
      LEFT JOIN LATERAL (
        SELECT s.id, s.current_period_start, s.current_period_end
          FROM subscriptions s
         WHERE s.organization_id = a.organization_id
         ORDER BY (s.id::text = COALESCE(a.after->>'subscriptionId', '')) DESC,
                  (s.status IN ('trialing','active','past_due','paused')) DESC,
                  s.updated_at DESC
         LIMIT 1
      ) s ON TRUE
      LEFT JOIN activation_codes ac
             ON a.after->>'codeId' IS NOT NULL
            AND ac.id::text = a.after->>'codeId'
      LEFT JOIN LATERAL (
        SELECT m.user_id FROM organization_members m
         WHERE m.organization_id = o.id AND m.role = 'owner'
         LIMIT 1
      ) ow ON TRUE
      LEFT JOIN users u      ON u.id = ow.user_id
     WHERE a.action IN ('subscription.subscription.activated', 'subscription.admin_granted')
       AND a.after->>'planCode' IS NOT NULL
       -- A trial or free grant is not a paid payment and has nothing to invoice.
       AND pl.code NOT IN ('trial', 'free')
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.activation_event_id = a.id::text)
       AND (${paymentId ?? null}::text IS NULL OR a.id::text = ${paymentId ?? null}::text)
     ORDER BY a.created_at ASC
     LIMIT ${limit}
  `)) as unknown as PaidPaymentRow[];
}

export interface IssueResult {
  issued: number;
  failed: number;
  numbers: string[];
  /** Ids of the rows just inserted (so the caller can compile them at once). */
  ids: string[];
}

/**
 * Number and snapshot every paid payment that has no invoice yet.
 *
 * One transaction per payment: the counter increment and the invoice insert
 * commit together, which is what keeps the series gapless.
 */
export async function issueInvoices(limit = 10, paymentId?: string): Promise<IssueResult> {
  const seller = sellerFromEnv();
  const vatRateBps = vatRateBpsFromEnv();
  const rows = await activationsWithoutInvoice(limit, paymentId);
  const result: IssueResult = { issued: 0, failed: 0, numbers: [], ids: [] };

  for (const row of rows) {
    try {
      const issued = await db.transaction(async (tx) => {
        const issuedAt = new Date();
        const year = issuedAt.getUTCFullYear();
        const counter = (await tx.execute(sql`
          INSERT INTO invoice_counters (year, last_number)
          VALUES (${year}, 1)
          ON CONFLICT (year) DO UPDATE
             SET last_number = invoice_counters.last_number + 1,
                 updated_at  = now()
          RETURNING last_number
        `)) as unknown as { last_number: number }[];

        const n = invoiceNumber(year, Number(counter[0]!.last_number));
        const doc = invoiceDocumentFor(row, seller, vatRateBps, n, issuedAt);

        const inserted = (await tx.execute(sql`
          INSERT INTO invoices (
            number, organization_id, activation_event_id, subscription_id, plan_code,
            currency, subtotal_millimes, vat_rate_bps, vat_millimes, total_millimes,
            usd_amount_cents, fx_rate, document, status, issued_at
          ) VALUES (
            ${n}, ${row.organization_id}::uuid, ${row.payment_id},
            ${row.subscription_id}::uuid, ${row.plan_code},
            ${doc.currency}, ${doc.subtotalMillimes}, ${doc.vatRateBps}, ${doc.vatMillimes},
            ${doc.totalMillimes}, ${doc.usdAmountCents}, ${doc.fxRate},
            ${JSON.stringify(doc)}::jsonb, 'issued', ${issuedAt.toISOString()}::timestamptz
          )
          RETURNING id::text AS id
        `)) as unknown as { id: string }[];
        return { number: n, id: inserted[0]!.id };
      });
      result.issued++;
      result.numbers.push(issued.number);
      result.ids.push(issued.id);
      log.info('invoice issued', { organizationId: row.organization_id, number: issued.number });
    } catch (e) {
      result.failed++;
      log.error('invoice issue failed', {
        organizationId: row.organization_id,
        paymentId: row.payment_id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return result;
}

/** The CLI's single-payment mode: returns the number, or null if nothing to do. */
export async function issueInvoiceForPayment(paymentId: string): Promise<string | null> {
  const r = await issueInvoices(1, paymentId);
  return r.numbers[0] ?? null;
}

export interface BuildResult {
  built: number;
  failed: number;
}

/** Where the invoice mark ships (public/logo is copied into both images). */
export function invoiceLogoPath(cwd: string = process.cwd()): string {
  return join(cwd, 'public', 'logo', 'zaino-invoice-lockup.png');
}

/**
 * Compile the PDF for every issued invoice that lacks one.
 *
 * `attempts < 3` is the give-up rule: a template bug would otherwise retry
 * forever, and three failures with the error stored is a bug report, not a
 * silent queue. A later deploy can reset attempts after fixing the cause.
 *
 * `invoiceId` limits the pass to ONE invoice — the CLI and `issueInvoices`
 * use it to compile a just-issued invoice immediately, so the customer's
 * invoice is ready within one job tick of redeeming the code.
 */
export async function buildPendingInvoices(limit = 5, invoiceId?: string): Promise<BuildResult> {
  const rows = (await db.execute(sql`
    SELECT id, document
      FROM invoices
     WHERE pdf IS NULL AND status = 'issued' AND attempts < 3
       AND (${invoiceId ?? null}::uuid IS NULL OR id = ${invoiceId ?? null}::uuid)
     -- Activation-code invoices first: a customer who just redeemed a code
     -- is waiting for the PDF in their inbox; historical grants are not
     -- emailed and can wait behind it.
     ORDER BY (document->'payment'->>'rail' = 'activation_code') DESC, created_at ASC
     LIMIT ${limit}
  `)) as unknown as { id: string; document: InvoiceDocument }[];

  const template = loadTemplate();
  const logoPath = invoiceLogoPath();
  const result: BuildResult = { built: 0, failed: 0 };

  for (const row of rows) {
    try {
      const pdf = await compileInvoicePdf(row.document, { template, logoPath, invoiceId: row.id });
      const sha = createHash('sha256').update(pdf).digest('hex');
      await db.execute(sql`
        UPDATE invoices
           SET pdf = ${pdf}, pdf_sha256 = ${sha}, attempts = attempts + 1,
               last_error = NULL, updated_at = now()
         WHERE id = ${row.id}::uuid
      `);
      result.built++;
      log.info('invoice pdf built', { invoiceId: row.id, bytes: pdf.length });
    } catch (e) {
      result.failed++;
      const message = e instanceof Error ? e.message : String(e);
      await db.execute(sql`
        UPDATE invoices
           SET attempts = attempts + 1, last_error = ${message.slice(0, 1000)},
               updated_at = now()
         WHERE id = ${row.id}::uuid
      `);
      log.error('invoice pdf failed', { invoiceId: row.id, error: message });
    }
  }
  return result;
}

export interface InvoiceListRow {
  id: string;
  number: string;
  /** The activation event this document was issued for. One invoice per
   *  activation — the exact key the payments table joins on. */
  activationEventId: string | null;
  issuedAt: string;
  totalMillimes: number;
  status: string;
  hasPdf: boolean;
}

/**
 * The org's invoices, plus those of orgs this person owned and then deleted:
 * a returning customer gets a new org but keeps the right to their receipts.
 */
function invoiceScope(organizationId: string, userId?: string) {
  return sql`(organization_id = ${organizationId}::uuid OR organization_id IN (
    SELECT m.organization_id
      FROM organization_members m
      JOIN organizations o ON o.id = m.organization_id
     WHERE m.user_id = ${userId ?? null}::uuid AND m.role = 'owner' AND o.status = 'deleted'
  ))`;
}

export async function listInvoices(
  organizationId: string,
  limit = 50,
  userId?: string,
): Promise<InvoiceListRow[]> {
  const rows = (await db.execute(sql`
    SELECT id, number, activation_event_id, issued_at, total_millimes, status,
           (pdf IS NOT NULL) AS has_pdf
      FROM invoices
     WHERE ${invoiceScope(organizationId, userId)}
     ORDER BY issued_at DESC
     LIMIT ${limit}
  `)) as unknown as {
    id: string;
    number: string;
    activation_event_id: string | null;
    issued_at: Date | string;
    total_millimes: number;
    status: string;
    has_pdf: boolean;
  }[];
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    activationEventId: r.activation_event_id,
    issuedAt: new Date(r.issued_at).toISOString(),
    totalMillimes: Number(r.total_millimes),
    status: r.status,
    hasPdf: r.has_pdf,
  }));
}

/** The stored PDF for one org's invoice, or null. */
export async function invoicePdf(
  organizationId: string,
  invoiceId: string,
  userId?: string,
): Promise<{ number: string; pdf: Buffer | null } | null> {
  const rows = (await db.execute(sql`
    SELECT number, pdf
      FROM invoices
     WHERE id = ${invoiceId}::uuid
       AND ${invoiceScope(organizationId, userId)}
     LIMIT 1
  `)) as unknown as { number: string; pdf: Buffer | null }[];
  const row = rows[0];
  return row ? { number: row.number, pdf: row.pdf } : null;
}

export interface AdminInvoiceRow {
  id: string;
  number: string;
  /** The activation this document was issued for — the payments join key. */
  activationEventId: string | null;
  orgName: string;
  issuedAt: string;
  totalMillimes: number;
  status: string;
  hasPdf: boolean;
}

/** The console's list: newest first, no customer PII beyond the org name. */
export async function listInvoicesForAdmin(limit = 100): Promise<AdminInvoiceRow[]> {
  const rows = (await db.execute(sql`
    SELECT i.id, i.number, i.activation_event_id, o.name AS org_name,
           i.issued_at, i.total_millimes, i.status,
           (i.pdf IS NOT NULL) AS has_pdf
      FROM invoices i
      JOIN organizations o ON o.id = i.organization_id
     ORDER BY i.issued_at DESC
     LIMIT ${limit}
  `)) as unknown as {
    id: string;
    number: string;
    activation_event_id: string | null;
    org_name: string;
    issued_at: Date | string;
    total_millimes: number;
    status: string;
    has_pdf: boolean;
  }[];
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    activationEventId: r.activation_event_id,
    orgName: r.org_name,
    issuedAt: new Date(r.issued_at).toISOString(),
    totalMillimes: Number(r.total_millimes),
    status: r.status,
    hasPdf: r.has_pdf,
  }));
}

/**
 * Project the console's invoice list to the shape `PaymentHistoryTable`
 * reads. The two share `activationEventId`, so the join is exact.
 */
export function adminInvoicesForPayments(
  rows: AdminInvoiceRow[],
): InvoiceListRow[] {
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    activationEventId: r.activationEventId,
    issuedAt: r.issuedAt,
    totalMillimes: r.totalMillimes,
    status: r.status,
    hasPdf: r.hasPdf,
  }));
}

/**
 * The stored PDF for ANY invoice, for the staff console.
 *
 * The customer route scopes on `organization_id = session org`; staff have no
 * org, so the console needs its own read. Same 409 contract for "issued but
 * PDF still compiling" so an operator sees the same state a customer does.
 */
export async function adminInvoicePdf(
  invoiceId: string,
): Promise<{ number: string; pdf: Buffer | null } | null> {
  const rows = (await db.execute(sql`
    SELECT number, pdf FROM invoices WHERE id = ${invoiceId}::uuid LIMIT 1
  `)) as unknown as { number: string; pdf: Buffer | null }[];
  const row = rows[0];
  return row ? { number: row.number, pdf: row.pdf } : null;
}

export interface InvoiceVerificationRow {
  id: string;
  number: string;
  orgName: string;
  issuedAt: string;
  totalMillimes: number;
  status: string;
  hasPdf: boolean;
}

/** One invoice by its number, for the barcode verification page. */
export async function invoiceForVerification(
  number: string,
): Promise<InvoiceVerificationRow | null> {
  const rows = (await db.execute(sql`
    SELECT i.id, i.number, o.name AS org_name, i.issued_at, i.total_millimes,
           i.status, (i.pdf IS NOT NULL) AS has_pdf
      FROM invoices i
      JOIN organizations o ON o.id = i.organization_id
     WHERE i.number = ${number}
     LIMIT 1
  `)) as unknown as {
    id: string;
    number: string;
    org_name: string;
    issued_at: Date | string;
    total_millimes: number;
    status: string;
    has_pdf: boolean;
  }[];
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    number: r.number,
    orgName: r.org_name,
    issuedAt: new Date(r.issued_at).toISOString(),
    totalMillimes: Number(r.total_millimes),
    status: r.status,
    hasPdf: r.has_pdf,
  };
}
