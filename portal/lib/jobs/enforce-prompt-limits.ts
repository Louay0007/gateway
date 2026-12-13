/**
 * enforce_prompt_limits — server-side TOKEN quota enforcement.
 *
 * The job name is historical (migrations 0007/0020); since 0023 it enforces
 * blended tokens only. Since 0038 the window is the subscription's BILLING
 * PERIOD (or the calendar month for a row with no period), and
 * `plans.token_limits` is the plan's monthly total SPLIT across its aliases
 * — 50M per period for Starter, not 50M per alias. `usageWindowForSubscription()`
 * is the only thing that decides which window applies; nothing here should
 * assume a day.
 *
 * When an org has used >= its limit on an alias, that alias is removed from
 * the gateway allowlist (team models + every key's models). When all
 * entitled aliases are exhausted, the allowlist becomes [] — every
 * inference 403s with `Out of <alias> tokens` for the rest of the period.
 *
 * Why narrow models instead of setting a tiny budget: LiteLLM reads a
 * budget of 0 as UNLIMITED, and budget math is customer-vs-upstream
 * denomination-sensitive. The model allowlist is exact: no alias listed
 * means no inference on that alias, with zero denomination risk.
 *
 * Idempotent: recomputes from the ledger every pass. An org under quota
 * is re-synced to its full plan allowlist (self-healing after drift), an
 * org over quota is narrowed. The next period restores automatically
 * because usage is windowed on the period.
 *
 * Runs every 5 minutes beside collect_usage. Enforcement lags a collection
 * pass by design — quota is ledger truth, not gateway-cache truth.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { updateKeyLimits, listKeys } from '@/lib/agentgateway/client';
import { getAllowedModels, keyKindForToken, modelsForKeyKind } from '@/lib/entitlements/allowed-models';
import { log } from '@/lib/log';

export interface EnforcePromptLimitsResult {
  scanned: number;
  narrowed: number;
  restored: number;
  failed: number;
}

interface OrgPlan {
  organization_id: string;
}

export async function enforcePromptLimits(): Promise<EnforcePromptLimitsResult> {
  const result: EnforcePromptLimitsResult = {
    scanned: 0,
    narrowed: 0,
    restored: 0,
    failed: 0,
  };

  // Live orgs with a live subscription. (The old `litellm_team_id IS NOT
  // NULL` gate is gone: there is no team to attach any more, and gating on
  // it would silently skip every org provisioned after the migration.)
  // `canceled`/`unpaid` are excluded on purpose (0066): those accounts are the
  // FREE tier, which has no prompt wall — their chat key is set by the free
  // sync, and re-pushing here would be at best a no-op. Free orgs with NO
  // subscription row never matched this query to begin with.
  // Plan/limits come from getAllowedModels per org (single wall with sync).
  // TOKEN WALL (0023): getAllowedModels withholds every alias whose blended
  // token budget is spent — one wall, one push.
  const orgs = (await db.execute(sql`
    SELECT o.id AS organization_id
      FROM organizations o
      JOIN subscriptions s ON s.organization_id = o.id
     WHERE o.status = 'active'
       AND s.status IN ('active', 'trialing', 'past_due', 'paused')
  `)) as unknown as OrgPlan[];

  for (const org of orgs) {
    result.scanned++;
    try {
      // Single wall: same helper sync() uses, so the two cannot disagree.
      // Window + allowed computed identically; renewal restores because the
      // new window starts with zero usage in it.
      const wall = await getAllowedModels(org.organization_id);

      // Per-key push, no team union any more: each key carries exactly its
      // kind's list (0066). A chat key keeps the chat list, an API key gets
      // the API list. Exhausting the month's API prompts must NOT close the
      // chat key — that is the regression this guards against. Keys are
      // matched by our own rows (litellm_key_hash = gateway resource id)
      // with the mint-time `zaino_org_id` metadata as backstop.
      const tokenRows = (await db.execute(sql`
        SELECT litellm_key_hash FROM api_keys
         WHERE organization_id = ${org.organization_id}::uuid
           AND revoked_at IS NULL
           AND litellm_key_hash IS NOT NULL
      `)) as unknown as { litellm_key_hash: string }[];
      const orgTokens = new Set(tokenRows.map((r) => r.litellm_key_hash));
      const keys = (await listKeys()).filter(
        (k) => orgTokens.has(k.id) || k.value.metadata?.zaino_org_id === org.organization_id,
      );
      for (const k of keys) {
        const models = modelsForKeyKind(wall, await keyKindForToken(org.organization_id, k.id));
        await updateKeyLimits(k.id, { models });
      }

      // Narrowed = a key lost an alias (API prompts spent, or a plan change).
      // Compare the API list, since that is the one this job can now narrow.
      const entitled = wall.entitled;
      if (wall.apiModels.length < entitled.length || wall.chatModels.length < entitled.length) result.narrowed++;
      else result.restored++;
    } catch (e) {
      result.failed++;
      log.error('enforce_prompt_limits: org failed', {
        organizationId: org.organization_id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}
