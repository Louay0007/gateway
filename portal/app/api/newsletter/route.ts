/**
 * POST /api/newsletter — subscribe an email from the marketing footer.
 *
 * The only public write in the product that needs no key, session or org:
 * the visitor is a stranger reading the site. That is why the guards here
 * are about abuse rather than identity:
 *
 *   1. a per-IP throttle FIRST (6/hour) before touching the database;
 *   2. a strict body schema — one string of at most 254 chars;
 *   3. the response is identical for a new and an already-subscribed
 *      address, so the endpoint cannot be used to probe who is on the list.
 */
import { z } from 'zod';

import { jsonError } from '@/lib/api/errors';
import { clientIp, rateLimit } from '@/lib/api/ratelimit';
import { subscribeToNewsletter } from '@/lib/newsletter/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOUR = 60 * 60_000;
const MAX_PER_HOUR = 6;

const Body = z.object({
  email: z.string().trim().min(1).max(254),
});

export async function POST(request: Request): Promise<Response> {
  const ip = clientIp(request);
  const limit = await rateLimit(`newsletter:ip:${ip}`, {
    max: MAX_PER_HOUR,
    windowMs: HOUR,
  });
  if (!limit.allowed) {
    return jsonError(
      'rate_limited',
      'Too many attempts from this connection. Try again later.',
      { 'Retry-After': String(limit.retryAfterSeconds) },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError('validation', 'Request body must be JSON.');
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return jsonError('validation', 'Enter a valid email address.');
  }

  const result = await subscribeToNewsletter(parsed.data.email);
  if (!result.ok) {
    return jsonError('validation', 'Enter a valid email address.');
  }

  return Response.json({ ok: true, message: 'You are on the list.' });
}
