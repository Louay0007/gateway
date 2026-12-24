import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  escapeLatex,
  formatDateFr,
  formatMillimes,
  formatUsdCents,
  formatVatRate,
} from '@/lib/invoices/format';
import { invoiceNumber, invoiceDocumentFor, type PaidPaymentRow } from '@/lib/invoices/document';
import { invoiceTokens, renderInvoiceLatex } from '@/lib/invoices/latex';
import { DEFAULT_LATEX_HTTP_URL, latexBackendFromEnv, latexHttpUrlFromEnv } from '@/lib/invoices/build';
import { INVOICE_TEMPLATE_FIELDS, type InvoiceDocument } from '@/lib/invoices/types';

const template = readFileSync('lib/invoices/template.tex', 'utf8');

const seller = {
  name: 'Zaino AI',
  address: 'Tunis, Tunisie',
  email: 'team@zaino-ai.com',
  phone: '+216 56 794 578',
};

function doc(partial: Partial<InvoiceDocument> = {}): InvoiceDocument {
  return {
    number: 'ZA-2026-000001',
    issuedAt: '2026-12-12T09:00:00Z',
    currency: 'TND',
    seller,
    customer: { name: 'Société Exemple SARL', email: 'compta@exemple.tn' },
    lines: [
      {
        description: 'Abonnement Zaino Pro',
        periodStart: '2026-12-01T00:00:00Z',
        periodEnd: '2027-01-01T00:00:00Z',
        quantity: 1,
        unitMillimes: 40_000,
        totalMillimes: 40_000,
      },
    ],
    subtotalMillimes: 40_000,
    vatRateBps: 0,
    vatMillimes: 0,
    totalMillimes: 40_000,
    payment: { method: 'carte bancaire', reference: 'PAY-1', status: 'paid', paidAt: '2026-12-10T14:32:00Z' },
    ...partial,
  };
}

describe('invoice money and dates', () => {
  it('formats millimes the Tunisian way: space thousands, comma decimals', () => {
    expect(formatMillimes(0)).toBe('0,000 DT');
    expect(formatMillimes(999)).toBe('0,999 DT');
    expect(formatMillimes(40_000)).toBe('40,000 DT');
    expect(formatMillimes(1_234_567)).toBe('1 234,567 DT');
    expect(formatMillimes(-40_000)).toBe('-40,000 DT');
    // Garbage is zero, never NaN on a customer document.
    expect(formatMillimes(Number.NaN)).toBe('0,000 DT');
  });

  it('dates the invoice on the Tunis calendar day, not UTC', () => {
    // 23:30 UTC on the 11th is 00:30 on the 12th in Tunis (UTC+1).
    expect(formatDateFr('2026-12-11T23:30:00Z')).toBe('12 décembre 2026');
    expect(formatDateFr('2026-01-01T00:00:00Z')).toBe('1 janvier 2026');
    expect(formatDateFr(null)).toBe('—');
  });

  it('formats VAT and USD', () => {
    expect(formatVatRate(1900)).toBe('19\u00a0%');
    expect(formatVatRate(750)).toBe('7,5\u00a0%');
    expect(formatUsdCents(1600)).toBe('16,00 USD');
  });
});

describe('LaTeX escaping', () => {
  it('escapes every special character exactly once', () => {
    const out = escapeLatex('A & B % 50 _x_ #1 $5 {y} ~z ^2 \\ end');
    expect(out).toContain('\\&');
    expect(out).toContain('\\%');
    expect(out).toContain('\\_');
    expect(out).toContain('\\#');
    expect(out).toContain('\\$');
    expect(out).toContain('\\{y\\}');
    expect(out).toContain('\\textasciitilde{}');
    expect(out).toContain('\\textasciicircum{}');
    expect(out).toContain('\\textbackslash{}');
    // The braces inserted by \textbackslash{} must NOT be escaped again.
    expect(out).not.toContain('\\textbackslash\\{\\}');
  });

  it('collapses control characters and whitespace into one space', () => {
    expect(escapeLatex('a\n\tb\u0000c')).toBe('a b c');
  });

  it('replaces non-Latin script rather than rendering it blank', () => {
    // helvet has no CJK glyphs; a silent blank name is worse than a mark.
    // (The fixture is CJK, not Arabic — Arabic is no longer a shipped locale.)
    expect(escapeLatex('公司')).toBe('??');
    expect(escapeLatex('Café')).toBe('Café');
  });
});

describe('the document built from a payment', () => {
  const row: PaidPaymentRow = {
    payment_id: '11111111-1111-1111-1111-111111111111',
    organization_id: '22222222-2222-2222-2222-222222222222',
    subscription_id: '33333333-3333-3333-3333-333333333333',
    amount_millimes: 40_000,
    currency: 'TND',
    usd_amount_cents: 1600,
    fx_rate: '3.1000',
    authorization_number: 'PAY-000123',
    verified_at: '2026-12-10T14:32:00Z',
    period_start: '2026-12-01T00:00:00Z',
    period_end: '2027-01-01T00:00:00Z',
    org_name: 'Société Exemple SARL',
    owner_name: 'Exemple',
    owner_email: 'compta@exemple.tn',
    plan_code: 'pro',
    plan_name: 'Zaino Pro',
  };

  it('carries the backend variables into the document', () => {
    const d = invoiceDocumentFor(row, seller, 0, 'ZA-2026-000001', new Date('2026-12-12T09:00:00Z'));
    expect(d.customer).toEqual({ name: 'Société Exemple SARL', email: 'compta@exemple.tn' });
    expect(d.lines[0]).toMatchObject({
      description: 'Abonnement Zaino Pro',
      periodStart: '2026-12-01T00:00:00.000Z',
      periodEnd: '2027-01-01T00:00:00.000Z',
      totalMillimes: 40_000,
    });
    expect(d.payment).toMatchObject({ method: 'carte bancaire', reference: 'PAY-000123', paidAt: '2026-12-10T14:32:00.000Z' });
    expect(d.usdAmountCents).toBe(1600);
    expect(d.fxRate).toBe(3.1);
  });

  it('computes VAT on the millimes and keeps the total exact', () => {
    const d = invoiceDocumentFor(row, seller, 1900, 'ZA-2026-000002', new Date('2026-12-12T09:00:00Z'));
    expect(d.vatMillimes).toBe(7600); // 40000 × 19%
    expect(d.totalMillimes).toBe(d.subtotalMillimes + d.vatMillimes);
  });

  it('shows the monthly period, falling back to the subscription when the payment has none', () => {
    // Monthly means activation → +1 month (12 Dec → 12 Jan), never a
    // calendar month.
    const d = invoiceDocumentFor(
      {
        ...row,
        period_start: null,
        period_end: null,
        subscription_period_start: '2026-12-12T00:00:00Z',
        subscription_period_end: '2027-01-12T00:00:00Z',
      },
      seller,
      0,
      'ZA-2026-000003',
      new Date('2026-12-12T09:00:00Z'),
    );
    // `noUncheckedIndexedAccess` is on, so index access is checked.
    expect(d.lines[0]!.periodStart).toBe('2026-12-12T00:00:00.000Z');
    expect(d.lines[0]!.periodEnd).toBe('2027-01-12T00:00:00.000Z');
  });

  it('numbers with the year and six digits', () => {
    expect(invoiceNumber(2026, 1)).toBe('ZA-2026-000001');
    expect(invoiceNumber(2026, 123456)).toBe('ZA-2026-123456');
  });

  it('prints an activation-code redemption as a code payment, never a card', () => {
    const d = invoiceDocumentFor(
      { ...row, authorization_number: null, via: 'activation_code', code_id: 'code-uuid', code_hint: '9QXD' },
      seller,
      0,
      'ZA-2026-000004',
      new Date('2026-12-12T09:00:00Z'),
    );
    expect(d.payment).toEqual({
      method: "code d'activation (WhatsApp)",
      reference: 'Code ZN-PRO-****-9QXD',
      rail: 'activation_code',
      status: 'paid',
      paidAt: '2026-12-10T14:32:00.000Z',
    });
    expect(d.lines[0]!.description).toBe("Abonnement Zaino Pro — code d'activation");
    expect(d.note).toContain("code d'activation");
    expect(d.note).not.toContain('carte bancaire');
    // The full code is never stored, so it can never be printed.
    expect(JSON.stringify(d)).not.toMatch(/ZN-PRO-[A-Z2-9]{4}-[A-Z2-9]{4}/);

    const tex = renderInvoiceLatex(d, template);
    expect(tex).toContain("Réglé le 10 décembre 2026 par code d'activation (WhatsApp)");
    expect(tex).toContain('Référence : Code ZN-PRO-****-9QXD');
    expect(tex).toContain("Abonnement Zaino Pro — code d'activation");
    expect(tex).not.toContain('carte bancaire');
  });

  it('falls back to the code id when no hint was recorded', () => {
    const d = invoiceDocumentFor(
      { ...row, via: 'activation_code', code_hint: null, code_id: 'code-uuid' },
      seller,
      0,
      'ZA-2026-000005',
      new Date('2026-12-12T09:00:00Z'),
    );
    expect(d.payment.method).toBe("code d'activation (WhatsApp)");
    expect(d.payment.reference).toBe("Code d'activation code-uuid");
  });
});

describe('the LaTeX template', () => {
  it('declares every field the renderer fills', () => {
    for (const field of INVOICE_TEMPLATE_FIELDS) {
      expect(template, `template is missing {{${field}}}`).toContain(`{{${field}}}`);
    }
  });

  it('carries no customer block (removed on request)', () => {
    expect(template).not.toContain('{{CUSTOMER}}');
    expect(template).not.toContain('Facturé à');
  });

  it('renders the WhatsApp mark on the phone number', () => {
    const tex = renderInvoiceLatex(doc(), template);
    expect(tex).toContain('\\faWhatsapp{}');
    expect(tex).toContain('+216 56 794 578');
  });

  it('renders the authenticity barcode only when a token exists', () => {
    const token = 'ZA-2026-000001-K7Q2M9P3H8-A1B2C3D4E5';
    const withCode = renderInvoiceLatex(doc(), template, { barcodeToken: token });
    // The bars are vector rules, and the human code is the same string.
    expect(withCode).toContain('\\rule{');
    expect(withCode).toContain(`\\texttt{${token}}`);

    const without = renderInvoiceLatex(doc(), template);
    expect(without).not.toContain('\\texttt{ZA-');
  });

  it('renders with no token left behind', () => {
    const tex = renderInvoiceLatex(doc(), template);
    expect(tex).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
    expect(tex).toContain('ZA-2026-000001');
    expect(tex).toContain('40,000 DT');
    expect(tex).toContain('Abonnement Zaino Pro');
  });

  it('escapes customer text on the way in', () => {
    // The line description is customer-influenced text that still prints
    // (the customer block itself was removed from the document).
    const tex = renderInvoiceLatex(
      doc({
        lines: [
          {
            description: 'A & B_%',
            quantity: 1,
            unitMillimes: 1000,
            totalMillimes: 1000,
          },
        ],
      }),
      template,
    );
    expect(tex).toContain('A \\& B\\_\\%');
  });

  it('prints the VAT as non-applicable when the rate is zero', () => {
    const tex = renderInvoiceLatex(doc(), template);
    expect(tex).toContain('TVA non applicable');
  });

  it('prints a VAT row when a rate is set', () => {
    const tex = renderInvoiceLatex(
      doc({ vatRateBps: 1900, vatMillimes: 7600, totalMillimes: 47_600 }),
      template,
    );
    expect(tex).toContain('TVA 19');
    expect(tex).toContain('7,600 DT');
    expect(tex).toContain('47,600 DT');
  });

  it('throws rather than shipping a half-rendered document', () => {
    const broken = template.replace('{{TOTAL}}', '{{NOT_A_FIELD}}');
    expect(() => renderInvoiceLatex(doc(), broken)).toThrow(/left a token behind/);
  });

  it('maps every declared field to a non-empty token', () => {
    const tokens = invoiceTokens(doc(), 'logo.png');
    for (const field of INVOICE_TEMPLATE_FIELDS) {
      expect(tokens[field], `${field} rendered empty`).not.toBe('');
    }
  });
});

describe('the compile backend', () => {  it('defaults to the local engine', () => {
    expect(latexBackendFromEnv({})).toBe('tectonic');
    expect(latexBackendFromEnv({ INVOICE_LATEX_BACKEND: 'TECTONIC' })).toBe('tectonic');
    expect(latexBackendFromEnv({ INVOICE_LATEX_BACKEND: 'nonsense' })).toBe('tectonic');
  });

  it('opts into HTTP only when named', () => {
    expect(latexBackendFromEnv({ INVOICE_LATEX_BACKEND: 'http' })).toBe('http');
    expect(latexBackendFromEnv({ INVOICE_LATEX_BACKEND: ' HTTP ' })).toBe('http');
  });

  it('uses the documented endpoint unless overridden', () => {
    expect(latexHttpUrlFromEnv({})).toBe(DEFAULT_LATEX_HTTP_URL);
    expect(latexHttpUrlFromEnv({ INVOICE_LATEX_HTTP_URL: 'https://latex.example/builds/sync' })).toBe(
      'https://latex.example/builds/sync',
    );
  });
});

describe('migration 0068', () => {
  const sql = readFileSync('db/migrations/0068_invoices.sql', 'utf8');

  it('makes one payment produce at most one invoice', () => {
    expect(sql).toMatch(/payment_d17_id\s+uuid UNIQUE/);
    // 0070 re-points this at the activation event; the invoice survives the
    // rail that created it.
    const m0070 = readFileSync('db/migrations/0070_drop_manual_payment_rail.sql', 'utf8');
    expect(m0070).toMatch(/ADD COLUMN IF NOT EXISTS activation_event_id/);
    expect(m0070).toMatch(/DROP COLUMN IF EXISTS payment_d17_id/);
  });

  it('constrains the number format and the arithmetic', () => {
    expect(sql).toMatch(/number ~ '\^ZA-\[0-9\]\{4\}-\[0-9\]\{6\}\$'/);
    expect(sql).toMatch(/CHECK \(total_millimes = subtotal_millimes \+ vat_millimes\)/);
  });

  it('keeps the PDF and its hash on the row', () => {
    expect(sql).toMatch(/pdf\s+bytea/);
    expect(sql).toMatch(/pdf_sha256\s+text/);
  });

  it('registers the job it depends on', () => {
    expect(sql).toContain("INSERT INTO job_runs (name) VALUES ('invoice_build')");
  });

  it('never cascades a delete into an invoice', () => {
    // payment/organization deletes must be refused, not cascade: the invoice
    // is the evidence that money arrived.
    expect(sql).toMatch(/organization_id\s+uuid NOT NULL REFERENCES organizations\(id\) ON DELETE RESTRICT/);
    expect(sql).toMatch(/payment_d17_id\s+uuid UNIQUE REFERENCES payments_d17\(id\) ON DELETE RESTRICT/);
  });
});

describe('the invoice routes and job', () => {
  it('both session routes resolve the org from the session', () => {
    for (const f of ['app/api/invoices/route.ts', 'app/api/invoices/[id]/route.ts']) {
      expect(readFileSync(f, 'utf8')).toContain('requireActiveOrg()');
    }
  });

  it('the download scopes by org AND id, and distinguishes not-ready', () => {
    const src = readFileSync('app/api/invoices/[id]/route.ts', 'utf8');
    expect(src).toContain('invoicePdf(ctx.orgId, id, ctx.userId)');
    expect(src).toContain("jsonError('conflict'");
    expect(src).toContain("'content-type': 'application/pdf'");
  });

  it('the job does both halves', () => {
    const jobs = readFileSync('scripts/jobs.ts', 'utf8');
    expect(jobs).toMatch(/name: 'invoice_build'/);
    expect(jobs).toContain('issueInvoices(');
    expect(jobs).toContain('buildPendingInvoices(');
  });
});
