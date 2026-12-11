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
import { updateTeamBudget, updateTeamModels, updateKeyLimits, listTeamKeys } from '@/lib/litellm/client';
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
  if (org?.litellmTeamId) {
    try {
      await updateTeamBudget(org.litellmTeamId, {
        maxBudgetUsd: budgetUsd,
        budgetDuration: spec.budgetDuration,
      });
    } catch (e) {
      failures.push(`team ${org.litellmTeamId}: ${String(e)}`);
    }

    // The team's OWN model list, which was missing here and is load-bearing.
    //
    // LiteLLM resolves a key's effective access as the intersection of the
    // key's models and its team's models. A team is created once, with
    // DEFAULT_MODELS, and never had its models pushed again — so the team
    // stayed at that original list forever. Every key inherited it, and a key
    // minted for a WIDER plan silently lost those models: the key said
    // {fast, smart, frontier}, the team said {fast}, the intersection was
    // {fast} — and the request 403'd with a message that blames the
    // credential rather than the team.
    //
    // This stayed invisible while every plan allowed exactly ['fast'], which
    // matched DEFAULT_MODELS by coincidence. It surfaced the moment migration
    // 0010 widened a plan allowlist past what the team was born with. The
    // push below is what keeps the team's list from ever being the narrower
    // of the two, so the intersection is decided by the plan alone.
    try {
      await updateTeamModels(org.litellmTeamId, allowedModels);
    } catch (e) {
      failures.push(`team ${org.litellmTeamId} models: ${String(e)}`);
    }

    const keys = await listTeamKeys(org.litellmTeamId);
    for (const k of keys) {
      try {
        // Per key, push the list that matches its KIND (0066). A chat key
        // keeps `chatModels` (always open for paid, fast+smart for free); an
        // API key gets `apiModels` (empty once the prompt allowance is
        // spent). Pushing one list to both is what would kill paid chat the
        // moment the API prompts run out — the bug this split exists to
        // prevent.
        const models = wallForKeys
          ? modelsForKeyKind(wallForKeys, await keyKindForToken(organizationId, k.token))
          : allowedModels;
        // k.token — LiteLLM's token id. The display mask ("sk-...")
        // answers 404 and would mark every org's sync failed.
        await updateKeyLimits(k.token, {
          models,
          maxBudget: budgetUsd,
          budgetDuration: spec.budgetDuration,
          // 0025: tokens (the allowlist) are the ONLY request-blocking
          // control. rpm/tpm/concurrency are null so LiteLLM never blocks
          // a request before the allowlist is narrowed.
          rpmLimit: null,
          tpmLimit: null,
          maxParallelRequests: null,
        });
        keysSynced++;
      } catch (e) {
        failures.push(`key ${k.token}: ${String(e)}`);
      }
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

  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
  });
  // No team: nothing to push, and nothing to cut either. A brand-new org's
  // team attaches in provisioning; the hourly reconcile retries this.
  if (!org?.litellmTeamId) return { ok: true, keysSynced: 0 };

  try {
    await updateTeamBudget(org.litellmTeamId, { maxBudgetUsd: 10000, budgetDuration: '30d' });
  } catch (e) {
    failures.push(`team budget: ${String(e)}`);
  }
  try {
    await updateTeamModels(org.litellmTeamId, free.models);
  } catch (e) {
    failures.push(`team models: ${String(e)}`);
  }

  // Only chat keys keep access. An account that WAS paid may still hold API
  // keys; on the free tier those must be DENIED (fast+smart with no prompt
  // wall would be free unlimited API access). So the chat key gets
  // fast+smart, every other key gets the deny-all sentinel via an empty list
  // — the exact split the paid path uses, with `apiModels = []`.
  for (const k of await listTeamKeys(org.litellmTeamId)) {
    try {
      const kind = await keyKindForToken(organizationId, k.token);
      await updateKeyLimits(k.token, {
        models: kind === 'chat' ? free.models : [],
        maxBudget: kind === 'chat' ? 10000 : CUT_BUDGET,
        budgetDuration: '30d',
        rpmLimit: null,
        tpmLimit: null,
        maxParallelRequests: null,
      });
      keysSynced++;
    } catch (e) {
      failures.push(`key ${k.token}: ${String(e)}`);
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
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, organizationId),
  });
  if (!org?.litellmTeamId) return;

  const failures: string[] = [];

  try {
    await updateTeamBudget(org.litellmTeamId, {
      maxBudgetUsd: CUT_BUDGET,
      budgetDuration: '30d',
    });
  } catch (e) {
    failures.push(`team: ${String(e)}`);
  }

  // Cut the TEAM's models too, not just each key's. The key-level cut alone
  // is sufficient to deny access — effective access is the intersection, so
  // an empty key list denies everything — but leaving the team carrying a
  // live model list means a key added out of band inherits access that no
  // entitlement backs. Re-subscribing restores it, because sync() now pushes
  // team models on the way up.
  try {
    await updateTeamModels(org.litellmTeamId, []);
  } catch (e) {
    failures.push(`team models: ${String(e)}`);
  }

  for (const k of await listTeamKeys(org.litellmTeamId)) {
    try {
      await updateKeyLimits(k.token, {
        models: [],
        maxBudget: CUT_BUDGET,
        budgetDuration: '30d',
        rpmLimit: null,
        tpmLimit: null,
        maxParallelRequests: null,
      });
    } catch (e) {
      failures.push(`key ${k.token}: ${String(e)}`);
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