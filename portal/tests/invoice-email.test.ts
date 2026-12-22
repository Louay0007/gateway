/**
 * The invoice email — pure content and the wiring it depends on.
 *
 * The live half (issue → compile PDF → email once, stamped emailed_at) is
 * proven against a real Postgres by `scripts/verify-activation-codes.ts`
 * section 9. Here we pin the wording the customer reads and the three
 * properties that would otherwise fail silently: the email carries every
 * detail printed on the invoice, it says the payment was an activation
 * code (never "carte bancaire"), and it never repeats the full code (only
 * the hash is stored, so there is nothing to repeat).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { invoiceEmailFor } from '@/lib/invoices/email-message';
import type { InvoiceDocument } from '@/lib/invoices/types';

const PORTAL = new URL('../', import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(PORTAL, rel), 'utf8');

function activationInvoice(over: Partial<InvoiceDocument> = {}): InvoiceDocument {
  return {
    number: 'ZA-2026-000042',
    issuedAt: '2026-12-22T10:00:00.000Z',
    currency: 'TND',
    seller: { name: 'Zaino AI', address: 'Tunis, Tunisie', email: 'team@zaino-ai.com', phone: '+216 56 794 578' },
    customer: { name: 'Société Exemple SARL', email: 'owner@exemple.tn' },
    lines: [
      {
        description: "Abonnement Zaino Pro — code d'activation",
        periodStart: '2026-12-22T10:00:00.000Z',
        periodEnd: '2027-01-22T10:00:00.000Z',
        quantity: 1,
        unitMillimes: 40_000,
        totalMillimes: 40_000,
      },
    ],
    subtotalMillimes: 40_000,
    vatRateBps: 0,
    vatMillimes: 0,
    totalMillimes: 40_000,
    payment: {
      method: "code d'activation (WhatsApp)",
      reference: 'Code ZN-PRO-****-9QXD',
      rail: 'activation_code',
      status: 'paid',
      paidAt: '2026-12-22T10:00:00.000Z',
    },
    note: "Payé par code d'activation acheté sur WhatsApp. Aucun prélèvement automatique ; l'abonnement ne se renouvelle pas.",
    ...over,
  };
}

describe('invoiceEmailFor', () => {
  it('carries number, plan, period, total, method and reference in text and HTML', () => {
    const email = invoiceEmailFor(activationInvoice());
    expect(email.subject).toBe('Votre facture Zaino AI ZA-2026-000042');
    for (const part of [
      'ZA-2026-000042',
      'Abonnement Zaino Pro',
      'Période : 22 décembre 2026 – 22 janvier 2027',
      'Total payé : 40,000 DT',
      "Moyen de paiement : code d'activation (WhatsApp)",
      'Référence : Code ZN-PRO-****-9QXD',
      'Payé le : 22 décembre 2026',
      'https://zaino-ai.com/dashboard/billing',
    ]) {
      expect(email.text, part).toContain(part);
    }
    expect(email.html).toContain('ZA-2026-000042');
    expect(email.html).toContain('40,000 DT');
    expect(email.html).toContain("Code ZN-PRO-****-9QXD");
    expect(email.html).toContain('cid:zaino-logo');
    expect(email.html).toContain('Voir mes factures');
  });

  it('says activation code, never carte bancaire', () => {
    const email = invoiceEmailFor(activationInvoice());
    expect(email.text).not.toContain('carte bancaire');
    expect(email.html).not.toContain('carte bancaire');
  });

  it('uses the plan name from the line description, and the period only when present', () => {
    const email = invoiceEmailFor(
      activationInvoice({
        lines: [{ description: 'Abonnement Zaino Max', quantity: 1, unitMillimes: 29_000, totalMillimes: 29_000 }],
        totalMillimes: 29_000,
        subtotalMillimes: 29_000,
        payment: { method: "code d'activation (WhatsApp)", rail: 'activation_code', status: 'paid' },
        note: undefined,
      }),
    );
    expect(email.text).toContain('Abonnement : Abonnement Zaino Max');
    expect(email.text).not.toContain('Période :');
    expect(email.text).not.toContain('Payé le :');
    expect(email.text).not.toContain('Référence :');
    expect(email.html).not.toContain('Période');
  });

  it('escapes HTML from the document', () => {
    const email = invoiceEmailFor(
      activationInvoice({
        number: 'ZA-2026-000042',
        payment: { method: '<script>x</script>', rail: 'activation_code', status: 'paid' },
      }),
    );
    expect(email.html).not.toContain('<script>x</script>');
    expect(email.html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });
});

describe('the email delivery pipeline (migration 0074 + jobs)', () => {
  it('migration 0074 adds the emailed_at ledger, the retry counter and the queue index', () => {
    const sql = read('db/migrations/0074_invoice_email.sql');
    for (const col of ['emailed_at', 'email_message_id', 'email_attempts', 'email_last_error']) {
      expect(sql, col).toContain(col);
    }
    expect(sql).toContain('invoices_pending_email_idx');
    expect(sql).toContain('emailed_at IS NULL AND pdf IS NOT NULL');
  });

  it('the sender claims atomically, stamps emailed_at, caps retries and targets activation-code invoices', () => {
    const src = read('lib/invoices/email.ts');
    expect(src).toContain("document->'payment'->>'rail' = 'activation_code'");
    expect(src).toContain('UPDATE invoices');
    expect(src).toContain('SET email_attempts = email_attempts + 1');
    expect(src).toContain('AND emailed_at IS NULL');
    expect(src).toContain('SET emailed_at = now()');
    expect(src).toContain('email_message_id');
    expect(src).toContain("contentType: 'application/pdf'");
    expect(src).toContain('facture-${row.number}.pdf');
    expect(src).toMatch(/MAX_EMAIL_ATTEMPTS = 3/);
  });

  it('the invoice job issues, builds and emails on a one-minute cadence', () => {
    const jobs = read('scripts/jobs.ts');
    expect(jobs).toContain("import { sendPendingInvoiceEmails } from '@/lib/invoices/email'");
    const block = jobs.slice(jobs.indexOf("name: 'invoice_build'"));
    expect(block).toContain('everyMs: 60_000');
    expect(block).toContain('issueInvoices(');
    expect(block).toContain('buildPendingInvoices(');
    expect(block).toContain('sendPendingInvoiceEmails(');
  });

  it('issuance stores the activation event id as text, never cast to uuid', () => {
    const src = read('lib/invoices/data.ts');
    expect(src).toContain('${row.payment_id},');
    expect(src).not.toContain('${row.payment_id}::uuid');
    expect(src).toContain("a.after->>'via'");
    expect(src).toContain("ac.hint");
  });

  it('the redeem route tells the customer the invoice is on its way', () => {
    expect(read('components/dashboard/activation-code-form.tsx')).toContain('Your invoice is on its way to your email.');
  });
});
