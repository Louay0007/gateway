/**
 * Newsletter subscriptions — the footer's email capture.
 *
 * Normalizes before writing so `Alex@Example.com` and `alex@example.com` are
 * one subscriber, and `ON CONFLICT DO NOTHING` makes a repeat submission a
 * no-op. The caller gets the same success either way: the response must not
 * reveal whether an address is already on the list.
 */
import { db } from '@/db';
import { newsletterSubscribers } from '@/db/schema';

export type SubscribeSource = 'footer';

/** Trim and lower-case; returns null when the address is not plausible. */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length === 0 || email.length > 254) return null;
  // Deliberately loose: one @, a dot in the domain, no whitespace. The
  // authoritative check is the database CHECK, which uses the same shape.
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  return email;
}

export async function subscribeToNewsletter(
  rawEmail: string,
  source: SubscribeSource = 'footer',
): Promise<{ ok: true } | { ok: false; reason: 'invalid' }> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, reason: 'invalid' };

  await db
    .insert(newsletterSubscribers)
    .values({ email, source })
    .onConflictDoNothing({ target: newsletterSubscribers.email });

  return { ok: true };
}
