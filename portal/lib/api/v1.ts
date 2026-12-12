/**
 * Authentication for the public `/api/v1` surface.
 *
 * Same credential as `/api/device/*` (a `zn-` gateway key hashed against
 * `api_keys.key_hash`, live key on an active org), but a different promise:
 * this is the documented, versioned API a customer integrates against, so the
 * error messages say what a client should do instead of what the desktop
 * panel needs.
 *
 * ONE THROTTLE BUCKET ACROSS EVERY v1 ROUTE, keyed by the key digest rather
 * than the plaintext: a client cannot dodge the limit by spreading calls over
 * usage, models and webhooks, and the throttle table holds no credential.
 *
 * The proxy does not give `/api/v1/*` a session (it is on PUBLIC_API), so this
 * function is the only authentication on the path. A route that forgets to
 * call it is an open route; tests/api-v1.test.ts asserts each handler does.
 */

import { jsonError } from '@/lib/api/errors';
import { MINUTE, rateLimit } from '@/lib/api/ratelimit';
import { bearerKey, keyDigest, keyInfoFor } from '@/lib/device/auth';
import { log } from '@/lib/log';

export interface ApiV1Caller {
  organizationId: string;
  /** The key's own expiry, if it has one. Null = no expiry. */
  expiresAt: string | null;
}

export type ApiV1Auth =
  | { ok: true; caller: ApiV1Caller }
  | { ok: false; response: Response };

const MAX_PER_MINUTE = 60;

export async function authenticateApiV1(request: Request): Promise<ApiV1Auth> {
  const key = bearerKey(request);
  if (!key) {
    return {
      ok: false,
      response: jsonError(
        'unauthorized',
        'Missing or malformed authorization header. Expected: Authorization: Bearer zn-…',
      ),
    };
  }

  try {
    const info = await keyInfoFor(key);
    if (!info) {
      return {
        ok: false,
        response: jsonError(
          'unauthorized',
          'Key not found, expired, revoked, or its organization is inactive.',
        ),
      };
    }

    const limit = await rateLimit(`api-v1:${keyDigest(key).slice(0, 32)}`, {
      max: MAX_PER_MINUTE,
      windowMs: MINUTE,
    });
    if (!limit.allowed) {
      return {
        ok: false,
        response: jsonError('rate_limited', 'Too many requests. Retry in a moment.', {
          'retry-after': String(limit.retryAfterSeconds),
        }),
      };
    }

    return {
      ok: true,
      caller: { organizationId: info.organizationId, expiresAt: info.expiresAt },
    };
  } catch (e) {
    // A database outage must not answer a machine client with Next's HTML
    // error page: the contract is `{ error: { code, message } }`. The detail
    // goes to the log, not to the caller.
    log.error('api v1: authentication lookup failed', {
      error: e instanceof Error ? e.message : String(e),
    });
    return {
      ok: false,
      response: jsonError('internal', 'Could not verify the key. Try again in a moment.'),
    };
  }
}

/** Every v1 JSON answer is uncacheable: it is per-key, per-moment state. */
export function v1Json(body: unknown, init?: ResponseInit): Response {
  return Response.json(body, {
    ...init,
    headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) },
  });
}
