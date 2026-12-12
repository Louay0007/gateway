/**
 * The invoice code: a short, per-invoice string that authenticates ONE
 * document.
 *
 * THE PROBLEM. A PDF is trivial to edit and re-print. A customer, a bank or a
 * committee holding a paper invoice needs a way to tell "this is what Zaino
 * issued" from "this is a plausible-looking document".
 *
 * THE SHAPE. Each invoice prints a Code 128 barcode carrying
 *
 *     ZA-2026-000042-<nonce10>-<signature10>
 *
 * where
 *
 *   nonce     = base32(sha256(invoice id))[0..10]
 *   signature = base32(HMAC-SHA256(secret, v1|number|total|issuedOn|nonce))[0..10]
 *
 * THE NONCE IS WHAT MAKES IT ONE INVOICE. It is derived from the row's uuid,
 * so two invoices never share a code, and a code copied from invoice A cannot
 * verify invoice B: the page looks B up and derives B's nonce, which differs.
 *
 * THE SIGNATURE IS WHAT MAKES IT AUTHENTIC. It covers the number, the total
 * and the issue date, with a secret that never leaves the server. Editing the
 * amount on the paper does not change the stored row, so the page still shows
 * the real amount beside a valid signature for the real one.
 *
 * WHY THE ID IS NOT IN THE TOKEN. It is 36 characters and the barcode has to
 * stay scannable. The nonce is a one-way digest of it: the page has the id,
 * the paper does not, and the digest is enough to bind the two.
 *
 * BASE32 CROCKFORD. No I, L, O or U, so a human typing the code under the
 * bars cannot confuse 1/I, 0/O. 32 divides 256 exactly, so `byte % 32` is
 * uniform: no modulo bias. 10 characters are 50 bits each for the nonce and
 * the signature.
 *
 * NO SECRET, NO CODE. When INVOICE_VERIFY_SECRET is unset the barcode is
 * omitted rather than signed with a default: a seal everyone can compute is
 * worse than none.
 */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Crockford base32: no I, L, O, U. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const NONCE_CHARS = 10;
export const SIG_CHARS = 10;

function base32(bytes: Buffer, length: number): string {
  let out = '';
  for (const byte of bytes) {
    out += ALPHABET[byte % 32];
    if (out.length === length) break;
  }
  return out;
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The per-invoice nonce: stable for a row, different for every row. */
export function nonceForInvoice(invoiceId: string): string {
  return base32(createHash('sha256').update(invoiceId, 'utf8').digest(), NONCE_CHARS);
}

export interface TokenFields {
  number: string;
  totalMillimes: number;
  /** Tunis calendar date, `YYYY-MM-DD`. */
  issuedOn: string;
  nonce: string;
}

/** The exact bytes the signature covers. One spelling, used by both sides. */
export function tokenMessage({ number, totalMillimes, issuedOn, nonce }: TokenFields): string {
  return `v1|${number}|${Math.round(totalMillimes)}|${issuedOn}|${nonce}`;
}

export function signToken(secret: string, fields: TokenFields): string {
  return base32(
    createHmac('sha256', secret).update(tokenMessage(fields), 'utf8').digest(),
    SIG_CHARS,
  );
}

export interface InvoiceIdentity {
  id: string;
  number: string;
  totalMillimes: number;
  issuedOn: string;
}

/** The full barcode payload for one invoice. */
export function barcodeTokenFor(secret: string, invoice: InvoiceIdentity): string {
  const nonce = nonceForInvoice(invoice.id);
  const signature = signToken(secret, { ...invoice, nonce });
  return `${invoice.number}-${nonce}-${signature}`;
}

export interface ParsedToken {
  number: string;
  nonce: string;
  signature: string;
}

/**
 * Parse what a scanner typed.
 *
 * Uppercased first: scanners default to upper, and a human retyping may use
 * lower. The alphabet is case-insensitive by construction.
 */
export function parseBarcodeToken(raw: string): ParsedToken | null {
  const token = String(raw ?? '').trim().toUpperCase();
  const m = /^(ZA-\d{4}-\d{6})-([0-9A-Z]{10})-([0-9A-Z]{10})$/.exec(token);
  if (!m) return null;
  return { number: m[1]!, nonce: m[2]!, signature: m[3]! };
}

export interface TokenVerdict {
  /** The code was issued for THIS invoice (its nonce matches the row id). */
  nonceOk: boolean;
  /** The number, total and date carry a valid HMAC from this deployment. */
  signatureOk: boolean;
}

export function verifyBarcodeToken(
  secret: string,
  parsed: ParsedToken,
  invoice: InvoiceIdentity,
): TokenVerdict {
  const nonce = nonceForInvoice(invoice.id);
  const signature = signToken(secret, { ...invoice, nonce });
  return {
    nonceOk: sameText(parsed.nonce, nonce),
    signatureOk: sameText(parsed.signature, signature),
  };
}

/**
 * The seal's secret, or null.
 *
 * A short value is refused (null) rather than used: a 3-character secret is a
 * forgeable invoice, and a missing barcode is visible while a weak one is
 * not. Production holds 32 random bytes as hex (64 chars).
 */
export function invoiceVerifySecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const value = env.INVOICE_VERIFY_SECRET?.trim();
  return value && value.length >= 16 ? value : null;
}
