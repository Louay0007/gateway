#!/usr/bin/env node
/**
 * Invoice CLI.
 *
 *   npm run invoice -- --preview [out.pdf]   render a sample, no database
 *   npm run invoice -- --payment <uuid>     render one paid D17 payment
 *   npm run invoice -- --build [n]          issue + render pending invoices
 *
 * The preview path exists so the design can be checked without a database
 * or a payment, and so a TeX change is visible before it reaches a customer.
 */

import '../scripts/env.mjs';

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { compileInvoicePdf } from '@/lib/invoices/build';
import { loadTemplate } from '@/lib/invoices/latex';
import { sellerFromEnv } from '@/lib/invoices/seller';
import type { InvoiceDocument } from '@/lib/invoices/types';

function logoPath(): string {
  return join(process.cwd(), 'public', 'logo', 'zaino-invoice-lockup.png');
}

function sample(
  seller: ReturnType<typeof sellerFromEnv>,
  plan: 'pro' | 'max' = 'pro',
): InvoiceDocument {
  const max = plan === 'max';
  const subtotal = max ? 70_000 : 40_000;
  return {
    number: max ? 'ZA-2026-000042' : 'ZA-2026-000001',
    issuedAt: '2026-12-12T09:00:00Z',
    currency: 'TND',
    seller,
    customer: {
      name: 'Société Exemple SARL',
      email: 'compta@exemple.tn',
    },
    lines: [
      {
        description: max ? 'Abonnement Zaino Max' : 'Abonnement Zaino Pro',
        // Monthly, from the activation date: 12 Dec → 12 Jan, not a
        // calendar month (lib/billing/service.ts rolls +1 month).
        periodStart: '2026-12-12T00:00:00Z',
        periodEnd: '2027-01-12T00:00:00Z',
        quantity: 1,
        unitMillimes: subtotal,
        totalMillimes: subtotal,
      },
    ],
    subtotalMillimes: subtotal,
    vatRateBps: 0,
    vatMillimes: 0,
    totalMillimes: subtotal,
    usdAmountCents: max ? 2900 : 1600,
    fxRate: 3.1,
    payment: {
      method: 'virement D17',
      reference: max ? 'D17-2026-000456' : 'D17-2026-000123',
      status: 'paid',
      paidAt: '2026-12-10T14:32:00Z',
    },
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const mode = args[0] ?? '--preview';

  if (mode === '--preview') {
    const out = args[1] ?? join(process.cwd(), 'tmp', 'invoice-preview.pdf');
    const doc = sample(sellerFromEnv(), args.includes('--max') ? 'max' : 'pro');
    const pdf = await compileInvoicePdf(doc, {
      template: loadTemplate(),
      logoPath: logoPath(),
      keepDir: args.includes('--keep'),
      // `--http` exercises the LaTeX-on-HTTP backend from the same CLI.
      backend: args.includes('--http') ? 'http' : undefined,
      // A fixed id for the sample: the barcode's nonce is derived from it.
      invoiceId: '00000000-0000-4000-8000-000000000042',
    });
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, pdf);
    // eslint-disable-next-line no-console
    console.log(`${out} (${pdf.length} bytes)`);
    return;
  }

  const { buildPendingInvoices, issueInvoiceForPayment } = await import('@/lib/invoices/data');
  if (mode === '--payment') {
    const id = args[1];
    if (!id) throw new Error('usage: --payment <payments_d17 id>');
    const number = await issueInvoiceForPayment(id);
    // eslint-disable-next-line no-console
    console.log(number ?? 'no invoice issued (not paid, or already invoiced)');
    return;
  }
  if (mode === '--build') {
    const limit = Number(args[1] ?? 5);
    const result = await buildPendingInvoices(limit);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result));
    return;
  }

  throw new Error(`unknown mode ${mode}`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
