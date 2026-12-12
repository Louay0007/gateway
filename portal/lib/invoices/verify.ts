/**
 * The invoice seal: a short HMAC that makes a printed invoice checkable.
 *
 * THE PROBLEM. A PDF is trivial to edit and re-print. A customer, a bank or a
 * committee holding a paper invoice needs a way to tell "this is what Zaino
 * issued" from "this is a plausible-looking document".
 *
 * THE SHAPE. The seal covers the fields a forger would change and a reader can
 * compare by eye:
 *
 *     v1|<number>|<total millimes>|<issuedOn YYYY-MM-DD>
 *
 * HMAC-SHA256 with a server-held secret, truncated to 16 bytes and encoded
 * base64url (22 characters). 128 bits is far beyond guessing and short enough
 * that the whole verification URL fits in a small QR.
 *
 * THE QR CARRIES A URL, NOT A BLOB. Scanning it opens
 * /admin/invoices/verify with the four fields and the signature as query
 * parameters, so a human with a phone camera lands on a page that recomputes
 * the MAC and compares it with the database row. The URL is not the proof;
 * the secret is. The page is staff-only, so the URL alone reveals nothing.
 *
 * NO SECRET, NO SEAL. When INVOICE_VERIFY_SECRET is unset the QR is omitted
 * from the invoice rather than signed with a default: a seal everyone can
 * compute is worse than none.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export interface InvoiceSeal {
  number: string;
  totalMillimes: number;
  /** Tunis calendar date, `YYYY-MM-DD`. */
  issuedOn: string;
}

export const SEAL_VERSION = '1';
const SIG_BYTES = 16;

/** The exact bytes a signature covers. One spelling, used by sign and verify. */
export function sealMessage(seal: InvoiceSeal): string {
  return `v${SEAL_VERSION}|${seal.number}|${Math.round(seal.totalMillimes)}|${seal.issuedOn}`;
}

export function signSeal(secret: string, seal: InvoiceSeal): string {
  return createHmac('sha256', secret)
    .update(sealMessage(seal), 'utf8')
    .digest()
    .subarray(0, SIG_BYTES)
    .toString('base64url');
}

/**
 * Whether `signature` is this seal's. Fails closed on anything malformed, and
 * compares in constant time (the length check first: timingSafeEqual throws on
 * different lengths).
 */
export function verifySeal(secret: string, seal: InvoiceSeal, signature: string): boolean {
  if (!secret || !signature) return false;
  const expected = signSeal(secret, seal);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The seal's secret, or null.
 *
 * A short value is refused (null) rather than used: a 3-character secret is
 * a forgeable invoice, and failing to a missing QR is visible while a weak
 * seal is not. Production holds 32 random bytes as hex (64 chars).
 */
export function invoiceVerifySecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const value = env.INVOICE_VERIFY_SECRET?.trim();
  return value && value.length >= 16 ? value : null;
}

export function invoiceVerifyBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.INVOICE_VERIFY_BASE_URL?.trim() || 'https://zaino-ai.com';
}

/** The canonical seal for a document field set. */
export function sealOf(number: string, totalMillimes: number, issuedOn: string): InvoiceSeal {
  return { number, totalMillimes, issuedOn };
}

/** The query string the QR (and the console's links) carry. One spelling. */
export function sealQuery(seal: InvoiceSeal, signature: string): URLSearchParams {
  const params = new URLSearchParams();
  params.set('v', SEAL_VERSION);
  params.set('n', seal.number);
  params.set('t', String(Math.round(seal.totalMillimes)));
  params.set('d', seal.issuedOn);
  params.set('s', signature);
  return params;
}

/**
 * Parse the verify page's query parameters.
 *
 * Deliberately strict: a number that is not `ZA-YYYY-NNNNNN`, a total that is
 * not a non-negative integer, or a date that is not `YYYY-MM-DD` is a
 * malformed link, not a seal to check. Returns the seal and the signature.
 */
export function parseSealParams(
  params: Record<string, string | string[] | undefined>,
): { seal: InvoiceSeal; signature: string } | null {
  const one = (k: string): string | null => {
    const v = params[k];
    const s = Array.isArray(v) ? v[0] : v;
    return typeof s === 'string' && s.length > 0 ? s : null;
  };

  const version = one('v');
  const number = one('n');
  const total = one('t');
  const issuedOn = one('d');
  const signature = one('s');
  if (version !== SEAL_VERSION || !number || !total || !issuedOn || !signature) return null;
  if (!/^ZA-[0-9]{4}-[0-9]{6}$/.test(number)) return null;
  if (!/^[0-9]{1,12}$/.test(total)) return null;
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(issuedOn)) return null;
  // base64url of 16 bytes is exactly 22 characters.
  if (!/^[A-Za-z0-9_-]{22}$/.test(signature)) return null;

  return { seal: sealOf(number, Number(total), issuedOn), signature };
}
