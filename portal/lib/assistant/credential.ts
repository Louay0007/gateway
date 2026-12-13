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
import { generateKey } from '@/lib/agentgateway/client';
import { log } from '@/lib/log';

/** The only model tier the assistant may use: cheap, fast, good enough to explain a plan. */
const ASSISTANT_MODELS = ['fast'];

/**
 * The assistant's pinned metadata identity. There is no org behind this
 * key; collector attribution resolves it to no org (unmapped, exactly as
 * the old assistant-team spend was), and the daily guard in
 * lib/assistant/limit.ts is the spend bound — the gateway-side monthly
 * USD budget died with the team concept (a catalog miss would have made
 * it silently unlimited anyway).
 */
const ASSISTANT_IDENTITY = 'assistant';

export interface AssistantCredential {
  /** `sk-` plaintext. Never logged, never returned to a client. */
  gatewayKey: string;
  /** LiteLLM's token id, so a revoked key can be recognised and replaced. */
  keyToken: string;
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
  // Any key we are replacing may still be live at the gateway. Revoke it AFTER
  // the new one is stored, so a failure here never leaves the assistant with no
  // credential at all (same ordering as lib/chat/key.ts).
  const previous = (await db.execute(sql`
    SELECT key_token FROM assistant_state WHERE id = 1 AND key_token IS NOT NULL LIMIT 1
  `)) as unknown as { key_token: string }[];

  const random = crypto.randomUUID().replace(/-/g, '');
  const gatewayKey = `sk-zaino-assistant-${random}`;

  const issued = await generateKey({
    key: gatewayKey,
    keyAlias: 'zaino-assistant',
    // No org and no user behind this key; the pinned identity above is what
    // the ledger attribution sees, stable across rotations.
    organizationId: ASSISTANT_IDENTITY,
    userId: ASSISTANT_IDENTITY,
    models: ASSISTANT_MODELS,
    // The old gateway-side rpm/parallel brakes are gone with the team
    // budget; the route throttle + daily guard bound this key instead.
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
    const { deleteKey } = await import('@/lib/agentgateway/client');
    void deleteKey(stale).catch(() => {
      // Best-effort: a stale key that outlives its row is a small leak, not a
      // break. It cannot spend past its own budget.
    });
  }

  return { gatewayKey: issued.key, keyToken: issued.token };
}
