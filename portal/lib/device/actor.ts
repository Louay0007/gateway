/**
 * Session-or-device-key actor resolution for routes a browser and a
 * device client both call (the chat conversation surface).
 *
 * Kept OUT of lib/device/auth.ts on purpose: that module is imported by
 * light unit tests that cannot load NextAuth, and authorize.ts pulls the
 * whole Auth.js stack in. The split keeps device/auth.ts to crypto+DB.
 */

import { requireActiveOrg } from '@/lib/auth/authorize';
import { AuthzError } from '@/lib/auth/errors';
import { bearerKey, deviceActorForKey } from '@/lib/device/auth';

/**
 * Session first, device key second. A signed-in browser keeps its exact
 * current semantics (including the 403-for-no-org case); only an
 * unauthenticated request falls through to the key, so a bad key never
 * masks a permission error behind a 401.
 */
export async function requireActiveOrgOrDeviceKey(request: Request): Promise<{
  orgId: string;
  userId: string;
  role: string;
}> {
  try {
    return await requireActiveOrg();
  } catch (e) {
    if (!(e instanceof AuthzError) || e.code !== 'unauthorized') throw e;
    const key = bearerKey(request);
    const actor = key ? await deviceActorForKey(key) : null;
    if (!actor) throw e;
    return { orgId: actor.organizationId, userId: actor.userId, role: actor.role };
  }
}
