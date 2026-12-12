/**
 * Webhook payload signing and verification.
 *
 * THE FORMAT IS STRIPE'S, DELIBERATELY: `t=<unix>,v1=<hex hmac>`, where the
 * signed bytes are `${t}.${rawBody}`. It is documented in exactly those
 * terms, so a customer can verify with twenty lines in any language, and
 * every existing `stripe.webhooks.constructEvent`-shaped habit transfers.
 *
 * WHY THE TIMESTAMP IS INSIDE THE SIGNED STRING. Without it, a captured
 * delivery is valid forever and can be replayed by anyone. With it, the
 * receiver can reject anything older than a few minutes, and the attacker
 * cannot move the timestamp without invalidating the MAC.
 *
 * WHY `v1=` AND NOT A BARE HEX. The version prefix is the room to rotate the
 * scheme later without a flag day: a receiver accepts any version it knows
 * and ignores the rest.
 *
 * The secret is hex text from the database; HMAC takes it as UTF-8 bytes,
 * which is what the documented snippets do too.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_VERSION = 'v1';

/** Header the customer verifies. */
export const SIGNATURE_HEADER = 'x-zaino-signature';
export const EVENT_HEADER = 'x-zaino-event';
export const EVENT_ID_HEADER = 'x-zaino-event-id';
export const DELIVERY_HEADER = 'x-zaino-delivery-id';

/** How old a timestamp may be before verification refuses it. */
export const DEFAULT_TOLERANCE_SECONDS = 300;

export function hmacHex(secret: string, signedPayload: string): string {
  return createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
}

/** The value of the signature header for one delivery. */
export function signPayload(
  secret: string,
  body: string,
  timestamp: number = Math.floor(Date.now() / 1000),
): string {
  return `t=${timestamp},${SIGNATURE_VERSION}=${hmacHex(secret, `${timestamp}.${body}`)}`;
}

export interface VerifyOptions {
  /** Reject timestamps older/newer than this. Default 5 minutes. */
  toleranceSeconds?: number;
  /** Injectable clock, so the test is not a sleep. */
  now?: number;
}

/**
 * Whether `header` is a valid, fresh signature of `body` with `secret`.
 *
 * Fails closed on every malformed input: no header, no `t`, no `v1`, a
 * non-numeric timestamp, a hex string of the wrong length, or a timestamp
 * outside the tolerance (in either direction, so a clock-skewed forger is
 * not accepted as "old").
 */
export function verifySignature(
  secret: string,
  header: string | null | undefined,
  body: string,
  options: VerifyOptions = {},
): boolean {
  if (!header) return false;

  let timestamp: number | null = null;
  let provided: string | null = null;
  for (const part of header.split(',')) {
    const [k, v] = part.trim().split('=', 2);
    if (k === 't' && v && /^\d+$/.test(v)) timestamp = Number(v);
    if (k === SIGNATURE_VERSION && v) provided = v;
  }
  if (timestamp === null || provided === null) return false;

  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > tolerance) return false;

  const expected = hmacHex(secret, `${timestamp}.${body}`);
  // Length check first: timingSafeEqual throws on different lengths.
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(expected, 'hex'));
}
