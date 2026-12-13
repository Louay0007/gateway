/**
 * First-login provisioning — Phase 1, MVP shape.
 *
 * The sequence:
 *
 *   1. Mirror user      (already done by the credentials provider)
 *   2. Create org       (local, transactional)
 *   3. Owner membership  (same transaction — an org with no owner is
 *                        unreachable and un-deletable)
 *   4. LiteLLM team     (remote; may fail)
 *
 * And then it STOPS. There is no step 5 and no step 6: this is an
 * individual-account MVP with no free tier, so a new account owns an org
 * and a team but no subscription, no entitlement, and therefore no
 * ability to spend or mint keys. The dashboard reads that absence as
 * "choose a plan" (lib/billing/planState), and the first subscription
 * activation is what pushes the real limits to the gateway.
 *
 * Step 4 can still fail without losing the org: a user whose team
 * creation failed has a valid org and a dashboard; they are simply at
 * the paywall with no gateway linkage, which is recoverable by re-running
 * provisioning (the entitlement reconcile re-pushes once they subscribe).
 */

import { eq } from 'drizzle-orm';
import { cache } from 'react';
import { db } from '@/db';
import { organizations, organizationMembers, users } from '@/db/schema';
import { slugCandidates, slugify } from '@/lib/org/slug';
import { log } from '@/lib/log';
import { startSignupTrial } from '@/lib/trial/auto-start';

// Re-exported so callers importing from provision keep working.
export { slugify, slugCandidates } from '@/lib/org/slug';

/**
 * There is no gateway-side tenant object to create at provisioning any
 * more. agentgateway keys are flat resources minted per org on demand
 * (lib/keys, lib/chat/key.ts) with the org id in metadata; the old
 * "team born narrow caps every key beneath it" failure class is deleted
 * with the team concept. `organizations.litellm_team_id` is now always
 * NULL and kept only so historical rows/queries keep working.
 */

/**
 * Derive a unique, URL-safe slug from a display name.
 *
 * Collision handling appends a short random suffix rather than failing:
 * two people named "Alex Kim" must not collide on the first login.
 *
 * Exported because the org-settings route renames the same entity and
 * must resolve collisions the same way — two implementations of "unique
 * slug" is two behaviours to keep in sync.
 */
export async function uniqueSlug(name: string): Promise<string> {
  for (const candidate of slugCandidates(name)) {
    const clash = await db.query.organizations.findFirst({
      where: eq(organizations.slug, candidate),
    });
    if (!clash) return candidate;
  }
  // Every candidate collided (astronomically unlikely). Use a unique one.
  return `${slugify(name)}-${crypto.randomUUID().slice(0, 8)}`;
}

/**
 * Request-scoped provisioning.
 *
 * The subtle part: in the App Router a layout and its page render
 * CONCURRENTLY, not in sequence. Provisioning in the layout alone means
 * the page can call `listMemberships()` before the provisioning
 * transaction commits, and a brand-new user gets bounced to /sign-in on
 * their very first dashboard load — a bug that disappears on the second
 * request and is invisible in any test that logs in first.
 *
 * `cache()` scopes this to one execution per request, so the layout and
 * every page under it share a single promise: whichever component reaches
 * it first performs the work, and every other component awaits the same
 * result. Pages must call this BEFORE reading memberships.
 */
export const ensureSessionReady = cache(async (userId: string) => {
  return ensurePersonalOrg(userId);
});

/**
 * Ensure a user has a personal organization, subscription, and a team in
 * LiteLLM. Safe to call on every authenticated request — it is a no-op
 * once the user has an org.
 *
 * Returns the org and whether provisioning was created this call.
 */
export async function ensurePersonalOrg(userId: string): Promise<{
  organizationId: string;
  created: boolean;
}> {
  // The common path: already a member somewhere.
  const existing = await db.query.organizationMembers.findFirst({
    where: eq(organizationMembers.userId, userId),
  });
  if (existing) {
    return { organizationId: existing.organizationId, created: false };
  }

  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new Error(`provision: user ${userId} not found`);

  const displayName = user.name?.trim() || user.email.split('@')[0] || 'My Org';
  const slug = await uniqueSlug(displayName);

  // 2–3. Org + owner membership together. Without the membership the org
  // is orphaned and requireOrgMembership would 404 for its creator.
  const created = await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(organizations)
      .values({ name: displayName, slug, keyOwnership: 'platform' })
      .returning();
    if (!org) throw new Error('provision: failed to create organization');

    await tx.insert(organizationMembers).values({
      organizationId: org.id,
      userId,
      role: 'owner',
    });
    return org;
  });

  // 4. No gateway object to create (see DEFAULT_MODELS note above). The
  //    first key mint (chat or API) creates the org's gateway presence
  //    with its metadata, allowlist attached at birth.

  // Start the free trial the marketing page promises.
  //
  // ONLY on the `created` path: an existing member has already been here, and
  // a trial must never overwrite a subscription they bought. The call is
  // idempotent and swallows its own failures, so a trial misconfiguration
  // leaves the account at the paywall rather than breaking sign-up.
  //
  // This replaces the old behaviour of leaving a brand-new account with no
  // subscription at all — which meant a visitor who read "3-day trial, no
  // card" landed on "Choose a plan", and the only route to the trial was a
  // promo code published on no page.
  await startSignupTrial(created.id);

  return { organizationId: created.id, created: true };
}
