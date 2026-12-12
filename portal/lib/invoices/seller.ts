/**
 * The seller's identity on an invoice.
 *
 * THERE IS NO TABLE FOR THIS. The company is pre-incorporation: no row in
 * `organizations` describes the seller, and the invoice must not pretend a
 * matricule fiscal exists before the SUARL does. So the identity is
 * configuration, read per call (not captured at import) so a deploy can set
 * it without a rebuild:
 *
 *   INVOICE_SELLER_NAME      default "Zaino AI"
 *   INVOICE_SELLER_ADDRESS   default "Tunis, Tunisie"
 *   INVOICE_SELLER_EMAIL     default "team@zaino-ai.com"
 *   INVOICE_SELLER_PHONE     default "+216 56 794 578"
 *   INVOICE_SELLER_MF        matricule fiscal   (unset until incorporation)
 *   INVOICE_SELLER_RC        registre de commerce / RNE
 *   INVOICE_VAT_BPS          TVA in basis points, default 0
 *
 * VAT DEFAULTS TO ZERO ON PURPOSE. A company that is not registered cannot
 * charge TVA, and printing 19% without a matricule fiscal would be a false
 * invoice. When the SUARL exists, set INVOICE_VAT_BPS=1900 and the two legal
 * ids: the template starts printing them and the VAT row stops saying
 * "non applicable".
 */

import type { InvoiceParty } from './types';

export function sellerFromEnv(env: Record<string, string | undefined> = process.env): InvoiceParty {
  return {
    name: env.INVOICE_SELLER_NAME?.trim() || 'Zaino AI',
    address: env.INVOICE_SELLER_ADDRESS?.trim() || 'Tunis, Tunisie',
    email: env.INVOICE_SELLER_EMAIL?.trim() || 'team@zaino-ai.com',
    phone: env.INVOICE_SELLER_PHONE?.trim() || '+216 56 794 578',
    taxId: env.INVOICE_SELLER_MF?.trim() || undefined,
    registry: env.INVOICE_SELLER_RC?.trim() || undefined,
  };
}

/**
 * The VAT rate in basis points. Clamped to 0..10000 and defaulted to 0:
 * a typo must never produce a 190000 % invoice.
 */
export function vatRateBpsFromEnv(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.INVOICE_VAT_BPS ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(10_000, Math.floor(raw));
}
