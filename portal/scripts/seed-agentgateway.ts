/**
 * Seed agentgateway with every live portal key (one-time migration).
 *
 * Run INSIDE the jobs container after the agentgateway stack is up:
 *
 *   docker compose run --rm --no-deps jobs node --experimental-transform-types \
 *     --import ./scripts/register-ts-resolve.mjs scripts/seed-agentgateway.ts
 *
 * For each live api_keys row (personal/device) the customer-presented
 * `zn-` hash is already ours (`key_hash` = sha256(zn-key)), so keys seed
 * by hash without plaintext. Chat keys were stored sealed in their `sk-`
 * form; the sealed value decrypts to the same body, and the hash is
 * recomputed over the `zn-` form the browser path now presents. The
 * assistant key seeds the same way from assistant_state.
 *
 * Idempotent: a key whose `zaino_key_hash` metadata already exists at the
 * gateway is skipped (but its row token is still reconciled). After
 * seeding, `api_keys.litellm_key_hash` / `chat_credentials.litellm_key_hash`
 * / `assistant_state.key_token` hold AGENTGATEWAY resource ids — the
 * column names are legacy, the values are the new gateway's identifiers.
 *
 * allowedModels comes from the same wall the sync job pushes
 * (getAllowedModels + per-kind split), so a key seeds with exactly the
 * access it had the moment before cutover.
 */

import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { createKeyByHash, listKeys, updateKey } from '@/lib/agentgateway/client';
import { getAllowedModels, keyKindForToken, modelsForKeyKind } from '@/lib/entitlements/allowed-models';
import { open } from '@/lib/crypto/sealed';
import { log } from '@/lib/log';

const sha256Hex = (s: string) => createHash('sha256').update(s).digest('hex');

async function main(): Promise<void> {
  const existing = await listKeys();
  const byHash = new Map<string, string>();
  for (const k of existing) {
    const h = k.value.metadata?.zaino_key_hash;
    if (typeof h === 'string' && h.length > 0) byHash.set(h, k.id);
  }

  let created = 0;
  let skipped = 0;
  let failed = 0;

  const seedOne = async (input: {
    keyHashHex: string;
    name: string;
    metadata: Record<string, unknown>;
    models: string[];
    reconcile: (token: string) => Promise<void>;
  }) => {
    try {
      let token = byHash.get(input.keyHashHex);
      if (token) {
        // Already seeded: still push the CURRENT allowlist (expands
        // claude-* twins in the client), so re-running this seed after a
        // client change converges existing keys instead of skipping them.
        await updateKey(token, { models: input.models });
        skipped++;
      } else {
        const issued = await createKeyByHash({
          keyHashHex: input.keyHashHex,
          name: input.name,
          metadata: input.metadata,
          models: input.models,
        });
        token = issued.token;
        byHash.set(input.keyHashHex, token);
        created++;
      }
      await input.reconcile(token);
    } catch (e) {
      failed++;
      log.error('seed: key seeding failed', {
        name: input.name,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  };

  // ── Personal + device keys ──────────────────────────────────────────
  const keyRows = (await db.execute(sql`
    SELECT id, organization_id, created_by, name, key_hash, litellm_key_hash, kind
      FROM api_keys
     WHERE revoked_at IS NULL AND kind <> 'chat' AND key_hash IS NOT NULL
  `)) as unknown as Array<{
    id: string; organization_id: string; created_by: string; name: string;
    key_hash: string; litellm_key_hash: string | null; kind: string;
  }>;

  for (const row of keyRows) {
    let models: string[] = [];
    try {
      const wall = await getAllowedModels(row.organization_id, row.created_by);
      const kind = row.litellm_key_hash
        ? await keyKindForToken(row.organization_id, row.litellm_key_hash)
        : 'api';
      models = modelsForKeyKind(wall, kind);
    } catch (e) {
      log.warn('seed: wall unreadable, seeding with no models (deny-all until sync)', {
        keyId: row.id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    await seedOne({
      keyHashHex: row.key_hash,
      name: row.name,
      metadata: {
        zaino_org_id: row.organization_id,
        zaino_user_id: row.created_by,
        zaino_key_hash: row.key_hash,
      },
      models,
      reconcile: async (token) => {
        await db.execute(sql`
          UPDATE api_keys SET litellm_key_hash = ${token} WHERE id = ${row.id}::uuid
        `);
      },
    });
  }

  // ── Chat keys (sealed sk- form → hash over the zn- form) ────────────
  const chatRows = (await db.execute(sql`
    SELECT c.organization_id, c.key_ciphertext, k.id AS api_key_id
      FROM chat_credentials c
      JOIN api_keys k
        ON k.organization_id = c.organization_id
       AND k.kind = 'chat'
       AND k.revoked_at IS NULL
  `)) as unknown as Array<{
    organization_id: string; key_ciphertext: Buffer; api_key_id: string;
  }>;

  for (const row of chatRows) {
    let gatewayKey: string;
    try {
      gatewayKey = open(row.key_ciphertext);
    } catch (e) {
      failed++;
      log.error('seed: chat credential does not decrypt — CHAT_KEY_SECRET mismatch?', {
        organizationId: row.organization_id,
        error: e instanceof Error ? e.message : String(e),
      });
      continue;
    }
    const znKey = gatewayKey.startsWith('sk-') ? `zn-${gatewayKey.slice(3)}` : gatewayKey;
    const hash = sha256Hex(znKey);
    let models: string[] = [];
    try {
      const wall = await getAllowedModels(row.organization_id);
      models = wall.chatModels;
    } catch {
      models = ['fast', 'smart'];
    }
    await seedOne({
      keyHashHex: hash,
      name: 'chat',
      metadata: {
        zaino_org_id: row.organization_id,
        zaino_user_id: '',
        zaino_key_hash: hash,
      },
      models,
      reconcile: async (token) => {
        // key_hash becomes the zn- hash the collector joins on (it held
        // the sk- form's hash before cutover).
        await db.execute(sql`
          UPDATE api_keys SET litellm_key_hash = ${token}, key_hash = ${hash} WHERE id = ${row.api_key_id}::uuid
        `);
        await db.execute(sql`
          UPDATE chat_credentials SET litellm_key_hash = ${token}
           WHERE organization_id = ${row.organization_id}::uuid
        `);
      },
    });
  }

  // ── Assistant key ───────────────────────────────────────────────────
  const assistant = (await db.execute(sql`
    SELECT key_ciphertext FROM assistant_state WHERE id = 1 AND key_ciphertext IS NOT NULL
  `)) as unknown as Array<{ key_ciphertext: Buffer }>;
  if (assistant[0]) {
    try {
      const plaintext = open(assistant[0].key_ciphertext);
      const hash = sha256Hex(plaintext);
      await seedOne({
        keyHashHex: hash,
        name: 'zaino-assistant',
        metadata: {
          zaino_org_id: 'assistant',
          zaino_user_id: 'assistant',
          zaino_key_hash: hash,
        },
        models: ['fast'],
        reconcile: async (token) => {
          await db.execute(sql`
            UPDATE assistant_state SET key_token = ${token} WHERE id = 1
          `);
        },
      });
    } catch (e) {
      failed++;
      log.error('seed: assistant credential does not decrypt', {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  console.log(JSON.stringify({ created, skipped, failed }));
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
