/**
 * The gateway credential the public assistant spends.
 *
 * WHY A SYSTEM KEY AND NOT A CUSTOMER'S. The playground deliberately refuses to
 * hold a server key (see app/api/playground/route.ts, "THE METERING INVARIANT"),
 * because there the visitor is a customer with a pool to spend. The marketing
 * assistant's visitor has no account at all, so there is no pool to charge —
 * the only honest model is a key the company owns, with its own budget, whose
 * spend still lands in `usage_records` like every other inference.
 *
 * WHY STILL METERED. The invariant is "no unmetered model path", not "no system
 * key". This key goes through LiteLLM, so the spend ledger records it; the
 * daily guard in lib/assistant/limit.ts bounds how much it can ever cost.
 *
 * WHY A TEAM OF ITS OWN. A LiteLLM key belongs to a team, and a team is the
 * only place to hang a hard monthly budget that no route can raise. One team,
 * one key, one alias (`assistant`), one model tier — the smallest credential
 * the product has.
 *
 * LAZY AND SELF-HEALING. Minted on first use, cached sealed (the same envelope
 * as `chat_credentials`), and re-minted when the gateway no longer accepts it.
 * Nothing runs at boot, so a marketing page render never waits on LiteLLM.
 */

import { sql } from 'drizzle-orm';

import { db } from '@/db';
import { createTeam, generateKey } from '@/lib/litellm/client';
import { log } from '@/lib/log';

/** The only model tier the assistant may use: cheap, fast, good enough to explain a plan. */
const ASSISTANT_MODELS = ['fast'];

/**
 * Monthly budget for the assistant team, in USD. A catastrophe stop, not a
 * forecast: the daily guard should always fire first. Must never be 0 —
 * LiteLLM reads a zero budget as UNLIMITED.
 */
const ASSISTANT_MONTH_BUDGET_USD = Number(process.env.ASSISTANT_MONTH_BUDGET_USD ?? 5);

/** Reserved team alias, so it can never collide with an organization slug lookup. */
const TEAM_ALIAS = 'zaino-assistant';

export interface AssistantCredential {
  /** `sk-` plaintext. Never logged, never returned to a client. */
  gatewayKey: string;
  /** LiteLLM's token id, so a revoked key can be recognised and replaced. */
  keyToken: string;
}

/**
 * A stable, non-secret id for the whole assistant: enough to uniqely address
 * its team row without inventing a second lookup table.
 */
async function ensureTeamId(): Promise<string> {
  const rows = (await db.execute(sql`
    SELECT litellm_team_id FROM assistant_state WHERE id = 1
  `)) as unknown as { litellm_team_id: string | null }[];

  const existing = rows[0]?.litellm_team_id;
  if (existing) return existing;

  const team = await createTeam({
    teamAlias: TEAM_ALIAS,
    // A monthly cap the route cannot raise: the wall is here, not in code.
    maxBudgetUsd: ASSISTANT_MONTH_BUDGET_USD,
    budgetDuration: '30d',
    models: ASSISTANT_MODELS,
  });

  await db.execute(sql`
    INSERT INTO assistant_state (id, litellm_team_id, updated_at)
    VALUES (1, ${team.team_id}, now())
    ON CONFLICT (id) DO UPDATE
       SET litellm_team_id = EXCLUDED.litellm_team_id, updated_at = now()
  `);

  return team.team_id;
}

/**
 * The cached key, or a fresh one.
 *
 * `force` skips the cache: the route calls it with `force: true` after the
 * gateway rejects the cached key (a 401 from a rotated secret), which is the
 * same self-healing `lib/chat/key.ts` does for customer credentials.
 */
export async function getAssistantCredential(opts: { force?: boolean } = {}): Promise<AssistantCredential> {
  if (!opts.force) {
    const cached = (await db.execute(sql`
      SELECT key_ciphertext, key_token
        FROM assistant_state
       WHERE id = 1 AND key_ciphertext IS NOT NULL
       LIMIT 1
    `)) as unknown as { key_ciphertext: Buffer; key_token: string }[];

    const row = cached[0];
    if (row?.key_token) {
      const { open } = await import('@/lib/crypto/sealed');
      try {
        return { gatewayKey: open(row.key_ciphertext), keyToken: row.key_token };
      } catch (e) {
        // A rotated AS_KEY_SECRET or a tampered row. Fall through to mint,
        // because refusing here would take the assistant down for a secret
        // change that is otherwise survivable.
        log.error('assistant: could not open the cached key', {
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }

  return mint();
}

async function mint(): Promise<AssistantCredential> {
  const teamId = await ensureTeamId();

  // Any key we are replacing may still be live at the gateway. Revoke it AFTER
  // the new one is stored, so a failure here never leaves the assistant with no
  // credential at all (same ordering as lib/chat/key.ts).
  const previous = (await db.execute(sql`
    SELECT key_token FROM assistant_state WHERE id = 1 AND key_token IS NOT NULL LIMIT 1
  `)) as unknown as { key_token: string }[];

  // A memorable-but-unique plaintext: LiteLLM wants `sk-[A-Za-z0-9_-]{16,100}`.
  const random = crypto.randomUUID().replace(/-/g, '');
  const gatewayKey = `sk-zaino-assistant-${random}`;

  const issued = await generateKey({
    key: gatewayKey,
    keyAlias: 'zaino-assistant',
    teamId,
    // No org and no user behind this key. The id is the team, which is what the
    // spend ledger will show, and it is stable across rotations.
    userId: teamId,
    models: ASSISTANT_MODELS,
    maxBudgetUsd: ASSISTANT_MONTH_BUDGET_USD,
    budgetDuration: '30d',
    // A second brake at the gateway itself: no single visitor can open dozens
    // of parallel streams, even if the route's own throttle were bypassed.
    rpmLimit: 60,
    maxParallelRequests: 4,
  });

  const { seal } = await import('@/lib/crypto/sealed');
  const ciphertext = seal(issued.key);

  await db.execute(sql`
    INSERT INTO assistant_state (id, key_ciphertext, key_token, updated_at)
    VALUES (1, ${ciphertext}, ${issued.token}, now())
    ON CONFLICT (id) DO UPDATE
       SET key_ciphertext = EXCLUDED.key_ciphertext,
           key_token      = EXCLUDED.key_token,
           updated_at     = now()
  `);

  const stale = previous[0]?.key_token;
  if (stale && stale !== issued.token) {
    const { deleteKey } = await import('@/lib/litellm/client');
    void deleteKey(stale).catch(() => {
      // Best-effort: a stale key that outlives its row is a small leak, not a
      // break. It cannot spend past its own budget.
    });
  }

  return { gatewayKey: issued.key, keyToken: issued.token };
}
