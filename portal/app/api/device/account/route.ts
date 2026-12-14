/**
 * DELETE /api/device/account — delete the signed-in account and its data.
 *
 * WHY THIS ROUTE EXISTS: the mobile app creates accounts through the device
 * flow, so both stores require it to let people delete them from inside the
 * app. App Store Guideline 5.1.1(v) is explicit — an app that supports
 * account creation must let people initiate deletion in the app — and
 * Google Play's User Data policy adds a web link, which is
 * `https://zaino-ai.com/account/delete`.
 *
 * WHY IT IS NOT `/api/account/delete`: that route is the BROWSER path. It
 * needs a session, an owner role and a typed slug, and it soft-deletes the
 * org while retaining the rows for the billing ledger. A device has no
 * session and no slug, and a person deleting from their phone expects their
 * chats to be gone, not merely unreachable. This route authenticates with
 * the `zn-` key itself and hard-purges the content.
 *
 * THE BEARER IS THE PROOF. There is no id in the request, so there is
 * nothing to guess: the key resolves to exactly one org and one user, and
 * that pair is the only thing this route can delete. That is the same IDOR
 * rule the rest of the device surface follows.
 *
 * IDEMPOTENT. A second call answers 200 with zero counts rather than 404 or
 * 409. The app retries after a network failure, and a retry must not be a
 * different outcome — the account is gone either way, which is what was
 * asked for.
 *
 * WHAT SURVIVES: `usage_records` (the billing ledger, no message content)
 * and the `audit_log` entry this route writes. Everything a person typed,
 * uploaded, remembered or scheduled is deleted.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { appendAudit } from '@/lib/audit';
import { errorResponse, jsonError } from '@/lib/api/errors';
import { MINUTE, rateLimit } from '@/lib/api/ratelimit';
import { bearerKey, deviceActorForKey, keyDigest } from '@/lib/device/auth';
import { purgeAccountData } from '@/lib/account/purge';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Deletion is expensive (a dozen deletes across the chat tables) and
 * irreversible, so it is throttled per key. A person deletes once; a loop
 * here is either a bug or an attack, and neither should be able to run the
 * purge hundreds of times a minute.
 */
const DELETE_MAX_PER_MINUTE = 5;

export async function DELETE(request: Request): Promise<Response> {
  const key = bearerKey(request);
  if (!key) {
    return jsonError('unauthorized', 'Missing or malformed authorization header.');
  }

  try {
    const actor = await deviceActorForKey(key);
    if (!actor) {
      // Unknown, revoked or expired key. The app clears its copy on 401, so
      // this is the answer that lets a person finish deleting after their
      // key lapsed — the account is already unreachable to them.
      return jsonError('unauthorized', 'Key not found, revoked or expired.');
    }

    const limit = await rateLimit(`device-account-delete:${keyDigest(key).slice(0, 32)}`, {
      max: DELETE_MAX_PER_MINUTE,
      windowMs: MINUTE,
    });
    if (!limit.allowed) {
      return jsonError('rate_limited', 'Too many deletion attempts. Retry in a moment.', {
        'retry-after': String(limit.retryAfterSeconds),
      });
    }

    const counts = await purgeAccountData({
      organizationId: actor.organizationId,
      userId: actor.userId,
    });

    // Written AFTER the purge so the entry records what actually went. The
    // audit row is the one thing that outlives the account, which is why it
    // carries counts and ids but never content.
    await appendAudit({
      actorType: 'user',
      actorId: actor.userId,
      organizationId: actor.organizationId,
      action: 'account.data_purged',
      targetType: 'user',
      targetId: actor.userId,
      after: { ...counts, ledgerRetained: true, via: 'device' },
    });

    // Any other live key for this org is now orphaned: its owner's content
    // is gone, so leaving it usable would let a second device keep spending
    // against an account that no longer has data. Revoke them locally; the
    // gateway wall already refuses a key with no entitlement.
    await db.execute(sql`
      UPDATE api_keys
         SET revoked_at = COALESCE(revoked_at, now())
       WHERE organization_id = ${actor.organizationId}::uuid
         AND revoked_at IS NULL
    `);

    log.warn('device: account deleted', {
      organizationId: actor.organizationId,
      userId: actor.userId,
      ...counts,
    });

    return Response.json({ deleted: true, ...counts });
  } catch (e) {
    return errorResponse(e);
  }
}
