/**
 * Production KeyStore — Drizzle over the `portal` database.
 *
 * This is the ONLY file in lib/keys that touches our schema. It never
 * reads LiteLLM's database: org → team mapping arrives
 * as `organizations.litellm_team_id` and everything else is REST.
 */

import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  apiKeys,
  auditLog,
  entitlements,
  organizationMembers,
  organizations,
  plans,
  subscriptions,
} from '@/db/schema';
import { planKindFor } from '@/lib/entitlements/plan-kind';
import { effectForStatus, resolveBudgetUsd, type Effect } from '@/lib/entitlements/policy';
import type {
  KeyAuditEntry,
  KeyPlan,
  KeyRow,
  KeyStore,
  OrgForKeys,
} from '@/lib/keys/types';

/** Statuses that keep an org alive; mirrors `subscriptions_one_live_idx`.
 * `trialing` is live: a redeemed trial grants full access for its window
 * (models + budget from the trial plan), ended only by the expiry job
 * flipping the status to `canceled`. Without it, key creation on a trial
 * org resolved no plan and the trial could never be used. */
const LIVE_STATUSES = ['active', 'trialing', 'past_due', 'paused'] as const;

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Rebuild a KeyPlan from the cached entitlement spec.
 *
 * `entitlements.effective` is written by syncOrganizationEntitlements()
 * and holds exactly the values that were pushed to the gateway. Reading
 * it means a key inherits the same ceiling the team's other keys have,
 * even mid-plan-change. Anything unparseable returns null and the caller
 * falls back to the subscription — a missing cache must degrade to
 * "compute it", never to "allow everything".
 */
function planFromEntitlement(
  row: { planId: string; planCode: string; effective: unknown },
): KeyPlan | null {
  const e = row.effective as Record<string, unknown> | null;
  if (!e || typeof e !== 'object') return null;

  const maxBudgetUsd = num(e.maxBudgetUsd);
  // A spec whose budget is missing or zero is not trustworthy: zero means
  // unlimited upstream, so refuse it rather than propagate it.
  if (maxBudgetUsd == null || maxBudgetUsd <= 0) return null;

  const models = Array.isArray(e.models)
    ? e.models.filter((m): m is string => typeof m === 'string')
    : null;
  if (models == null) return null;

  return {
    planId: row.planId,
    planCode: row.planCode,
    maxKeys: num(e.maxKeys) ?? 1,
    models,
    rpm: num(e.rpm),
    tpm: num(e.tpm),
    concurrency: num(e.concurrency),
    maxBudgetUsd,
    budgetDuration: typeof e.budgetDuration === 'string' ? e.budgetDuration : '30d',
    effect: e.effect === 'cut' ? 'cut' : ('full' satisfies Effect),
  };
}

export const store: KeyStore = {
  async orgWithTeam(organizationId): Promise<OrgForKeys | null> {
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, organizationId),
    });
    if (!org) return null;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      litellmTeamId: org.litellmTeamId,
    };
  },

  async memberLiteLLMUserId(organizationId, userId): Promise<string | null> {
    const rows = await db
      .select({ litellmUserId: organizationMembers.litellmUserId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      )
      .limit(1);
    return rows[0]?.litellmUserId ?? null;
  },

  async planForOrg(organizationId): Promise<KeyPlan | null> {
    // Free has no API keys, and the cached entitlement outlives a lapsed
    // plan, so the live subscription decides before the cache is read. Both
    // the dashboard mint and the device sign-in come through here.
    const [live] = await db
      .select({ code: plans.code, status: subscriptions.status, models: plans.models })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(
        and(
          eq(subscriptions.organizationId, organizationId),
          inArray(subscriptions.status, [...LIVE_STATUSES]),
        ),
      )
      .limit(1);
    if (!live || planKindFor(live.code, live.status) === 'free') return null;

    const cached = await db.query.entitlements.findFirst({
      where: eq(entitlements.organizationId, organizationId),
    });
    const fromCache = cached ? planFromEntitlement(cached) : null;
    // When a cached entitlement exists, prefer its budget/effect/limits
    // (they are exactly what was pushed to the gateway), but ALWAYS use
    // the live plan's model allowlist (entitled models) for validation.
    // The cached `effective.models` is quota-narrowed (sync writes
    // allowed = entitled WHERE tokens_used < limit), so validating new
    // keys against it blocks creation entirely when ANY alias is
    // exhausted — e.g. frontier spent blocks a key that would otherwise
    // work fine on smart. Quota is enforced at request time by the
    // narrowed team/key models already pushed to LiteLLM (key ∩ team),
    // not by refusing to mint. Mint with the full entitled list; the
    // gateway intersection narrows effective access immediately.
    if (fromCache) {
      return { ...fromCache, models: live.models ?? [] };
    }

    // Fallback: derive from the live subscription. Same numbers
    // resolveBudgetUsd() would produce, so a freshly-provisioned org that
    // has not synced yet still gets a correct (and correctly zero) budget.
    const rows = await db
      .select({
        planId: plans.id,
        planCode: plans.code,
        models: plans.models,
        maxKeys: plans.maxKeys,
        rpm: plans.rpmLimit,
        tpm: plans.tpmLimit,
        concurrency: plans.maxConcurrentRequests,
        includedSpendCents: plans.includedSpendCents,
        hardCapCents: plans.hardCapCents,
        rateMultiplierBps: plans.rateMultiplierBps,
        status: subscriptions.status,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(
        and(
          eq(subscriptions.organizationId, organizationId),
          inArray(subscriptions.status, [...LIVE_STATUSES]),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const effect = effectForStatus(row.status);
    return {
      planId: row.planId,
      planCode: row.planCode,
      maxKeys: row.maxKeys,
      models: row.models ?? [],
      rpm: row.rpm,
      tpm: row.tpm,
      concurrency: row.concurrency,
      maxBudgetUsd: resolveBudgetUsd(
        {
          includedSpendCents: row.includedSpendCents,
          hardCapCents: row.hardCapCents,
          rateMultiplierBps: row.rateMultiplierBps,
        },
        effect,
      ),
      budgetDuration: '30d',
      effect,
    };
  },

  async countActiveKeys(organizationId): Promise<number> {
    // Counted in SQL: revoking a key frees a slot immediately, so the
    // ceiling must be evaluated against unrevoked rows, not all rows.
    //
    // `kind <> 'chat'` is not cosmetic: the org's chat credential is a
    // LiteLLM key we issue ourselves (lib/chat/key.ts, kind='chat'), and
    // counting it here would let a chat turn eat one of a Starter
    // customer's three slots — invisible, and indistinguishable from a UI
    // bug at the keys tab.
    const rows = (await db.execute(sql`
      SELECT count(*)::int AS n
        FROM api_keys
       WHERE organization_id = ${organizationId}::uuid
         AND revoked_at IS NULL
         AND kind <> 'chat'
    `)) as unknown as { n: number }[];
    return rows[0]?.n ?? 0;
  },

  async insertKey(row): Promise<{ id: string }> {
    const [inserted] = await db
      .insert(apiKeys)
      .values({
        organizationId: row.organizationId,
        createdBy: row.createdBy,
        name: row.name,
        keyPrefix: row.keyPrefix,
        keyHash: row.keyHash,
        litellmKeyName: row.litellmKeyName,
        litellmKeyHash: row.litellmKeyHash,
        expiresAt: row.expiresAt,
        createdAt: row.createdAt,
        kind: row.kind,
        deviceName: row.deviceName ?? null,
      })
      .returning({ id: apiKeys.id });

    if (!inserted) throw new Error('insertKey returned no row');
    return { id: inserted.id };
  },

  async findKey(organizationId, keyId): Promise<KeyRow | null> {
    // Both predicates, always. A key id alone is not authorisation: this
    // is the tenant filter that keeps one org's key invisible to another.
    const row = await db.query.apiKeys.findFirst({
      where: and(eq(apiKeys.id, keyId), eq(apiKeys.organizationId, organizationId)),
    });
    return row ?? null;
  },

  /**
   * Resolve a presented key by its hash.
   *
   * This is the credential's own identity, so no tenant filter applies: the
   * hash IS the tenant proof. Used only by the device-authenticated revoke
   * route, where the caller has no session and can only prove ownership of
   * the key it is asking to end. Never expose the row — the caller gets the
   * id and expiry only.
   */
  async findByHash(keyHash: string): Promise<KeyRow | null> {
    const row = await db.query.apiKeys.findFirst({
      where: eq(apiKeys.keyHash, keyHash),
    });
    return row ?? null;
  },

  async markRevoked(keyId, at): Promise<void> {
    await db.update(apiKeys).set({ revokedAt: at }).where(eq(apiKeys.id, keyId));
  },

  async listActiveKeys(organizationId, limit): Promise<KeyRow[]> {
    return db.query.apiKeys.findMany({
      where: and(
        eq(apiKeys.organizationId, organizationId),
        isNull(apiKeys.revokedAt),
        // The chat product's own credential (kind='chat', lib/chat/key.ts)
        // is a row in this table for ledger attribution, not an API key the
        // customer owns. Listing it would show a key they never created,
        // name it "Chat", and offer a Revoke button whose only effect is to
        // break /chat until the next turn re-mints it. Excluded here for the
        // same reason countActiveKeys excludes it: one product must not
        // leak into the other's surface.
        ne(apiKeys.kind, 'chat'),
      ),
      orderBy: (fields, operators) => [operators.desc(fields.createdAt)],
      limit,
    });
  },

  async appendAudit(entry: KeyAuditEntry): Promise<void> {
    await db.insert(auditLog).values({
      actorType: 'user',
      actorId: entry.actorId,
      organizationId: entry.organizationId,
      action: entry.action,
      targetType: 'api_key',
      targetId: entry.targetId,
      after: entry.after,
    });
  },
};
