/**
 * Entitlement sync — plan × subscription status → LiteLLM enforcement.
 *
 * This is the single writer of the `entitlements` table and the only thing
 * that pushes limits to the gateway. "One function, one writer, idempotent."
 *
 * Two properties are load-bearing and are the reason this file is shaped
 * the way it is:
 *
 *   1. CACHING BEFORE PUSHING. The intended state is written to
 *      `entitlements` BEFORE the gateway is touched, and marked `synced`
 *      only after every push succeeds. A dashboard must never claim a
 *      customer is starved while their key still works.
 *
 *   2. 0 IS NOT "DENY". LiteLLM's limiter reads a limit of 0 as
 *      "unlimited". Cutting access therefore means 0.000001. Writing 0
 *      grants unlimited access to a customer we meant to suspend — the
 *      most expensive possible bug in this system.
 */

import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { entitlements, organizations, plans, subscriptions, auditLog } from '@/db/schema';
import { updateKeyLimits, listKeys } from '@/lib/agentgateway/client';
import { getAllowedModels, keyKindForToken, modelsForKeyKind, freePlanLimits, type AllowedModelsResult } from '@/lib/entitlements/allowed-models';
import { planKindFor } from '@/lib/entitlements/plan-kind';
import {
  CUT_BUDGET,
  effectForStatus,
  resolveBudgetUsd,
  resolveTokenLimits,
  type Effect,
} from '@/lib/entitlements/policy';
import { activeGrandfather, type GrandfatheredTerms } from '@/lib/entitlements/allowed-models';
import { log } from '@/lib/log';

// The rules (CUT_BUDGET, STATUS_EFFECT, resolveBudgetUsd) live in
// ./policy — pure, importable without a database, unit-tested there.
// Re-exported so existing callers of sync.ts keep working.
export { CUT_BUDGET, STATUS_EFFECT, resolveBudgetUsd } from '@/lib/entitlements/policy';
export type { Effect } from '@/lib/entitlements/policy';

export interface SyncResult {
  ok: boolean;
  error?: string;
  effect: Effect;
  budgetUsd: number;
  keysSynced: number;
}

/**
 * The org's subscription, WHATEVER its status.
 *
 * The cut statuses (canceled, unpaid, incomplete) are deliberately NOT
 * in the `subscriptions_one_live_idx` predicate — that index guarantees
 * at most one LIVE row. But a cut has to be pushed through the normal
 * path (team AND every key) for it to actually take effect, so
 * resolving only live rows made cancellation unenforceable:
 * `cancelSubscription` flips the status to 'canceled', the sync then
 * found nothing to resolve, answered "no live subscription", and the
 * keys kept the old plan's budget. The money-path proof
 * (`make verify-metering`) is what caught it.
 *
 * The billing service keeps exactly one subscription row per org for
 * its lifetime (mutated in place), so "the row" is unambiguous here.
 * For legacy multi-row orgs, prefer a live row, then the most recently
 * updated — never a canceled row over an active one.
 */
async function resolveSubscription(orgId: string) {
  const rows = (await db.execute(sql`
    SELECT s.id, s.status, s.current_period_end, s.grandfathered_terms,
           p.id AS plan_id, p.code AS plan_code,
           p.included_spend_cents, p.hard_cap_cents, p.rpm_limit,
           p.tpm_limit, p.max_concurrent_requests, p.models,
           p.max_keys, p.rate_multiplier_bps, p.trial_days,
           p.token_limits
      FROM subscriptions s
      JOIN plans p ON p.id = s.plan_id
     WHERE s.organization_id = ${orgId}
     ORDER BY (s.status IN ('active','past_due','paused')) DESC,
              s.updated_at DESC
     LIMIT 1
  `)) as unknown as {
    id: string; status: string; plan_id: string; plan_code: string;
    included_spend_cents: number; hard_cap_cents: number | null;
    rpm_limit: number | null; tpm_limit: number | null;
    max_concurrent_requests: number | null; models: string[];
    max_keys: number; rate_multiplier_bps: number;
    trial_days: number; token_limits: unknown;
    current_period_end: string | null;
    grandfathered_terms: GrandfatheredTerms | null;
  }[];
  return rows[0] ?? null;
}

export interface EntitlementSpec {
  effect: Effect;
  planCode: string;
  rpm: number | null;
  tpm: number | null;
  concurrency: number | null;
  models: string[];
  maxKeys: number;
  maxBudgetUsd: number;
  budgetDuration: string;
  /** Raw blended tokens; the values SUM to the plan's shared pool (0039). */
  tokenLimits: Record<string, number>;
}


/**
 * The gateway resource ids of this org's live keys, from our own rows.
 *
 * The push loop matches gateway records by id against this set (and by
 * the `zaino_org_id` metadata stamped at mint as a backstop), so an org
 * only ever rewrites its own keys. There is no team to list keys by any
 * more — listKeys() returns every key on the gateway.
 */
async function orgKeyTokens(organizationId: string): Promise<Set<string>> {
  const rows = (await db.execute(sql`
    SELECT litellm_key_hash FROM api_keys
     WHERE organization_id = ${organizationId}::uuid
       AND revoked_at IS NULL
       AND litellm_key_hash IS NOT NULL
  `)) as unknown as { litellm_key_hash: string }[];
  return new Set(rows.map((r) => r.litellm_key_hash));
}

async function orgGatewayKeys(organizationId: string) {
  const tokens = await orgKeyTokens(organizationId);
  const all = await listKeys();
  return all.filter(
    (k) => tokens.has(k.id) || k.value.metadata?.zaino_org_id === organizationId,
  );
}

/**
 * Push an org's entitlement to the gateway.
 *
 * Idempotent: calling it repeatedly with the same inputs converges on the
 * same state, which is what makes the 1-hour reconcile job safe and what
 * makes a webhook replay harmless.
 */
export async function syncOrganizationEntitlements(
  organizationId: string,
  reason: string,
): Promise<SyncResult> {
  const live = await resolveSubscription(organizationId);
  if (!live) {
    // No subscription row at all. Since 0066 that is the FREE tier, not a
    // paywall: a brand-new signup and a cancelled customer both land here,
    // and both may chat 30 messages a day on fast+smart. They have no API
    // keys, so there is no prompt wall to push — only the team and the chat
    // key need the free model list. (The old behaviour, `forceCut`, would
    // have strangled the very chat key the free tier needs.)
    const synced = await syncFreeEntitlements(organizationId);
    return {
      ok: synced.ok,
      error: synced.error,
      effect: 'full',
      budgetUsd: 10000,
      keysSynced: synced.keysSynced,
    };
  }

  // Fetch the org once, BEFORE deciding the effect. Suspension is an
  // account-level gate, not a subscription state: a suspended org is cut
  // no matter how healthy its subscription looks. Doing this after the
  // push (the old shape) would have pushed full limits onto an org staff
  // had just suspended — the exact drift the reconciler exists to catch.
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
  });
  const suspended = org !== undefined && org !== null && org.status !== 'active';

  // A CANCELLED or EXPIRED subscription still has a row, and since 0066 that
  // account is FREE tier, not cut — it may chat 30 messages a day. The main
  // path below would push `effectForStatus('canceled') === 'cut'`, which
  // strangles the very chat key the free tier needs. So delegate any
  // free-kind account to the free sync, and let the cut path handle only the
  // genuinely cut states (paused, suspended).
  if (!suspended && planKindFor(live.plan_code, live.status) === 'free') {
    const synced = await syncFreeEntitlements(organizationId);
    return {
      ok: synced.ok,
      error: synced.error,
      effect: 'full',
      budgetUsd: 10000,
      keysSynced: synced.keysSynced,
    };
  }

  const effect: Effect = suspended ? 'cut' : effectForStatus(live.status);
  const budgetUsd = resolveBudgetUsd(
    {
      includedSpendCents: live.included_spend_cents,
      hardCapCents: live.hard_cap_cents,
      rateMultiplierBps: live.rate_multiplier_bps,
      planCode: live.plan_code,
    },
    effect,
  );

  // A paying customer finishes the period on the terms they bought (0060).
  // The pin is inert after `pinnedUntil`, so the fall-through below is the
  // renewal switch: same code, no flag, no job.
  const pinned = activeGrandfather(live.grandfathered_terms);
  const tokenLimits = resolveTokenLimits(
    {
      tokenLimits: (pinned?.tokenLimits ??
        (live as { token_limits?: Record<string, number> | null }).token_limits) ?? null,
    },
    effect,
  );

  // Token-only wall (0023): only tokens decide the allowlist. Prompts are
  // still collected (ledger column) for analytics but never enforce.
  let allowedModels: string[];
  /** The full wall, kept so each key can be pushed its OWN kind's list. */
  let wallForKeys: AllowedModelsResult | null = null;
  let quotaUsedTokensBy: Record<string, number> = {};
  let quotaTokenLimits: Record<string, number> = {};
  if (effect === 'cut') {
    allowedModels = [];
  } else if (suspended) {
    allowedModels = [];
  } else {
    try {
      const wall = await getAllowedModels(organizationId);
      // The team must carry the UNION of chat and API models: LiteLLM
      // resolves a key's effective access as key ∩ team, so a union keeps
      // the team from being the narrower of the two. The per-key split (a
      // chat key keeps chatModels, an API key gets apiModels) happens in the
      // push loop below — this is the shared ceiling.
      allowedModels = [...new Set([...wall.chatModels, ...wall.apiModels])];
      wallForKeys = wall;
      quotaUsedTokensBy = wall.usedTokensBy;
      quotaTokenLimits = wall.tokenLimits;
    } catch (e) {
      // Fail CLOSED on a wall read error: pushing the full list would grant
      // quota that may already be exhausted. The sync fails, stays pending,
      // and the retry queue re-attempts.
      const message = `quota wall unreadable: ${e instanceof Error ? e.message : String(e)}`;
      await db.update(entitlements)
        .set({ status: 'failed', lastError: message })
        .where(eq(entitlements.organizationId, organizationId));
      log.error('entitlement sync failed', { organizationId, reason, error: message });
      return { ok: false, error: message, effect, budgetUsd, keysSynced: 0 };
    }
  }

  const spec: EntitlementSpec = {
    effect,
    planCode: live.plan_code,
    // 0025: tokens (the allowlist) are the ONLY request-blocking control —
    // always null so LiteLLM can never block before the token wall narrows.
    rpm: null,
    tpm: null,
    concurrency: null,
    models: allowedModels,
    maxKeys: live.max_keys,
    maxBudgetUsd: budgetUsd,
    budgetDuration: '30d',
    tokenLimits,
  };

  // ── 1. Cache the intended state FIRST, so the dashboard is correct
  //       even if the gateway is unreachable.
  await db.insert(entitlements)
    .values({
      organizationId,
      planId: live.plan_id,
      planCode: live.plan_code,
      effective: spec as unknown as Record<string, unknown>,
      status: 'pending',
      attempts: 0,
      nextRetryAt: new Date(),
    })
    .onConflictDoUpdate({
      target: entitlements.organizationId,
      set: {
        planId: live.plan_id,
        planCode: live.plan_code,
        effective: spec as unknown as Record<string, unknown>,
        status: 'pending',
        attempts: 0,
        lastError: null,
        nextRetryAt: new Date(),
      },
    });

  const failures: string[] = [];
  let keysSynced = 0;

  // ── 2. Push down. Every key individually — a partial failure must not
  //       leave one key on an old plan while its siblings moved.
  // `allowedModels` is the QUOTA-NARROWED list (same wall enforce uses),
  // NOT the full plan list — pushing the full list is the leak that let
  // over-limit aliases keep serving. `[]` = deny all when every alias is
  // exhausted; verified via forceCut, which already pushes [] for cut orgs.
  // ── 2. Push down. Every key individually, its OWN kind's list (0066):
  //       a chat key keeps `chatModels`, an API key gets `apiModels`.
  //       `allowedModels: []` is deny-all natively in agentgateway — the
  //       sentinel translation layer is deleted with the team concept.
  //       There is no team budget/models push any more: there is no team.
  for (const k of await orgGatewayKeys(organizationId)) {
    try {
      const models = wallForKeys
        ? modelsForKeyKind(wallForKeys, await keyKindForToken(organizationId, k.id))
        : allowedModels;
      await updateKeyLimits(k.id, { models });
      keysSynced++;
    } catch (e) {
      failures.push(`key ${k.id}: ${String(e)}`);
    }
  }

  // ── 3. Record the outcome. `synced` only when everything landed.
  if (failures.length) {
    const message = failures.join('; ');
    await db.update(entitlements)
      .set({ status: 'failed', lastError: message })
      .where(eq(entitlements.organizationId, organizationId));

    log.error('entitlement sync failed', { organizationId, reason, error: message });
    return { ok: false, error: message, effect, budgetUsd, keysSynced };
  }

  await db.update(entitlements)
    .set({ status: 'synced', syncedAt: new Date(), lastError: null })
    .where(eq(entitlements.organizationId, organizationId));

  await db.insert(auditLog).values({
    actorType: 'system',
    action: 'entitlements.synced',
    organizationId,
    after: { effect, reason, plan: live.plan_code, budgetUsd, keysSynced, suspended, allowedModels, quotaUsedTokensBy, quotaTokenLimits },
  });

  return { ok: true, effect, budgetUsd, keysSynced };
}

/**
 * Push the FREE tier's limits to an org with no subscription (0066).
 *
 * The free tier's model list is fast+smart, its daily cap is enforced by our
 * own counter (`lib/chat/daily-quota.ts`), and it has no API keys — so the
 * gateway needs only two things: the team may reach fast+smart, and the chat
 * key (if one was ever minted) carries the same list. There is no prompt
 * wall to push because free has no API traffic.
 *
 * Budget is $10,000 upstream, NOT CUT_BUDGET: the free cap is a message
 * COUNT, enforced in our route, and the gateway must not block before that
 * counter does. The token ceiling on the free plan row is the backstop.
 */
async function syncFreeEntitlements(
  organizationId: string,
): Promise<{ ok: boolean; error?: string; keysSynced: number }> {
  const free = await freePlanLimits();
  const failures: string[] = [];
  let keysSynced = 0;

  // No team any more: push per key. Only chat keys keep access. An account
  // that WAS paid may still hold API keys; on the free tier those must be
  // DENIED (fast+smart with no prompt wall would be free unlimited API
  // access). So the chat key gets fast+smart, every other key gets [] —
  // the exact split the paid path uses, with `apiModels = []`.
  for (const k of await orgGatewayKeys(organizationId)) {
    try {
      const kind = await keyKindForToken(organizationId, k.id);
      await updateKeyLimits(k.id, { models: kind === 'chat' ? free.models : [] });
      keysSynced++;
    } catch (e) {
      failures.push(`key ${k.id}: ${String(e)}`);
    }
  }

  if (failures.length) {
    const message = failures.join('; ');
    log.error('free entitlement sync failed', { organizationId, error: message });
    return { ok: false, error: message, keysSynced };
  }
  return { ok: true, keysSynced };
}

/**
 * Cut access for an org with no resolvable subscription row.
 *
 * Separate from the main path because it must work when the
 * subscription rows are missing or inconsistent entirely (an org
 * suspended by staff, or one at the paywall). Team AND keys: a team-only
 * cut leaves any minted key spending under its own budget, which for
 * this path means a leftover credential on a deleted plan.
 */
async function forceCut(organizationId: string, reason: string, error: string): Promise<void> {
  const failures: string[] = [];
  for (const k of await orgGatewayKeys(organizationId)) {
    try {
      await updateKeyLimits(k.id, { models: [] });
    } catch (e) {
      failures.push(`key ${k.id}: ${String(e)}`);
    }
  }

  await db.insert(auditLog).values({
    actorType: 'system',
    action: 'entitlements.cut',
    organizationId,
    after: { reason, error, budgetUsd: CUT_BUDGET },
  });

  if (failures.length) {
    log.error('force cut: some limits could not be pushed', { organizationId, error: failures.join('; ') });
  }
}