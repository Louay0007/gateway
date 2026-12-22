/**
 * The invoice document — the exact variables a rendered invoice carries.
 *
 * IT IS A SNAPSHOT, NOT A VIEW. A row is built once, when the invoice is
 * issued, from the payment, the plan and the org as they are at that
 * moment, and stored as JSON beside the PDF. An organisation rename or a
 * plan re-price must never rewrite a document that was already sent to a
 * customer, so nothing here is re-derived at render time.
 *
 * Every field is a string or a number that came from the backend:
 *   organizations.name / slug          customer identity
 *   users.name / email (owner)         customer contact
 *   plans.name / code                  what was sold
 *   plans.price_cents / price_tnd_millimes  what was sold, at list price
 *   audit_log.created_at (activation)       when it took effect
 *   subscriptions.current_period_*     the period the money covers
 * Seller identity is configuration (INVOICE_SELLER_*), not a table: the
 * company is pre-incorporation and has no row anywhere yet.
 */

export interface InvoiceParty {
  name: string;
  address?: string;
  email?: string;
  phone?: string;
  /** Matricule fiscal (Tunisia). Absent until the SUARL exists. */
  taxId?: string;
  /** RNE / registre de commerce number. */
  registry?: string;
}

export interface InvoiceLine {
  description: string;
  /** ISO dates of the period the line covers, when it has one. */
  periodStart?: string;
  periodEnd?: string;
  quantity: number;
  /** Unit price in millimes (TND × 1000). */
  unitMillimes: number;
  totalMillimes: number;
}

export interface InvoicePayment {
  /** `code d'activation (WhatsApp)`, `carte bancaire`, … */
  method: string;
  /** Code hint (plan prefix + last four characters) or transfer reference. Never a card PAN. */
  reference?: string;
  status: string;
  paidAt?: string;
  /**
   * How the payment was recorded. `activation_code` marks an invoice from a
   * single-use code; the email sender uses it to pick which invoices to mail.
   */
  rail?: string;
}

export interface InvoiceDocument {
  number: string;
  issuedAt: string;
  currency: 'TND';
  seller: InvoiceParty;
  customer: InvoiceParty;
  lines: InvoiceLine[];
  subtotalMillimes: number;
  /** Basis points: 1900 = 19% TVA. 0 prints "TVA non applicable". */
  vatRateBps: number;
  vatMillimes: number;
  totalMillimes: number;
  /** The card-equivalent amount, when the rail recorded one. */
  usdAmountCents?: number | null;
  fxRate?: number | null;
  payment: InvoicePayment;
  /** One honest sentence under the totals, e.g. a credit applied. */
  note?: string;
}

/** Field names the template must contain, checked by the test. */
export const INVOICE_TEMPLATE_FIELDS = [
  'NUMBER',
  'ISSUED',
  'LOGO',
  'SELLER',
  'LINES',
  'SUBTOTAL',
  'VAT',
  'TOTAL',
  'PAYMENT',
  'LEGAL',
] as const;
