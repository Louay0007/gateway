/**
 * agentgateway config-resource client — the ONLY way the portal touches
 * the gateway's control plane.
 *
 * Verified live against v1.8.1 (binary smoke, 2026-12-13):
 *   PUT    /api/config/resources/llm.apiKey            create (collection upsert)
 *   GET    /api/config/resources/llm.apiKey            list {resources:[...]}
 *   PUT    /api/config/resources/llm.apiKey/{id}       update (full replace)
 *   DELETE /api/config/resources/llm.apiKey/{id}       revoke
 *
 * Semantics that shape this file:
 *   - There is no team. Per-key `allowedModels` is the whole wall:
 *     omitted = unconstrained, `[]` = deny-all (natively — the old
 *     `__no_model_allowed__` sentinel and its translation layer are gone).
 *   - No USD budgets are pushed. The product sells prompts (portal wall);
 *     a gateway budget that silently prices nothing is a hole, not a wall.
 *   - Updates REPLACE the record: metadata is not merged, and key/keyHash
 *     must be resent. updateKey therefore reads the current record first
 *     and replays keyHash + metadata with only allowedModels changed.
 *   - Writes apply asynchronously ("accepted on the next request", 401 if
 *     used instantly) — callers that spend a fresh key immediately must
 *     retry once on 401 (chat/key.ts does; key minting returns to a human).
 *   - The admin API is unauthenticated BY DESIGN and reachable only on
 *     the compose network (never published). If AGENTGATEWAY_ADMIN_KEY is
 *     set it is sent as a bearer for a future authenticated UI surface.
 *
 * Spend/usage reads live in ./request-logs.ts (SQL over request_logs);
 * the old REST spend-log polling and team endpoints are deleted.
 */

import { createHash } from 'node:crypto';
import { AGW_ADMIN_BASE } from '@/lib/agentgateway/endpoint';

export { getSpendLogs } from '@/lib/agentgateway/request-logs';
export type { SpendLogRow } from '@/lib/agentgateway/spend-row';

function adminHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = process.env.AGENTGATEWAY_ADMIN_KEY;
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

export class AgentgatewayError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = 'AgentgatewayError';
  }
}

/** @deprecated transitional alias for pre-migration callers/scripts. */
export const LiteLLMError = AgentgatewayError;

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${AGW_ADMIN_BASE}${path}`, {
      ...init,
      headers: { ...adminHeaders(), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    const cause =
      e instanceof Error && e.cause
        ? ` (${(e.cause as { code?: string; message?: string }).code ?? ''} ${
            (e.cause as { message?: string }).message ?? String(e.cause)
          })`.trimEnd() + ')'
        : '';
    throw new AgentgatewayError(
      `agentgateway ${path} unreachable: ${e instanceof Error ? e.message : String(e)}${cause}`,
      0,
      null,
    );
  }

  const text = await res.text();
  let body: unknown;
  try { body = JSON.parse(text); } catch { body = text; }

  if (!res.ok) {
    throw new AgentgatewayError(`agentgateway ${path} → ${res.status}`, res.status, body);
  }
  return body as T;
}

const sha256Hex = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Claude Desktop's picker names (`claude-fast`, …) are separate
 * `llm.models` entries in config.yaml, so a key must list them EXPLICITLY
 * to call them — agentgateway has no rewrite step (the edge used to map
 * claude-* → tier before the allowlist check). Portal plans speak tiers
 * only, so every push expands tier → tier + twin here, the single place.
 * `getKeyInfo` strips the twins back off for display: customers see the
 * tier names their plan actually sells.
 */
const TIER_TWINS: Record<string, string> = {
  fast: 'claude-fast',
  smart: 'claude-smart',
  frontier: 'claude-frontier',
  fable: 'claude-fable',
};

export function withClaudeTwins(models: string[]): string[] {
  const out = new Set(models);
  for (const m of models) {
    const twin = TIER_TWINS[m];
    if (twin) out.add(twin);
  }
  return [...out];
}

function withoutClaudeTwins(models: string[]): string[] {
  const twins = new Set(Object.values(TIER_TWINS));
  return models.filter((m) => !twins.has(m));
}

// ─────────────────────────────────────────────────────────────────────
//  API keys (llm.apiKey resources)
// ─────────────────────────────────────────────────────────────────────

export interface KeyResource {
  id: string;
  value: {
    key?: string;
    keyHash?: string;
    metadata?: Record<string, unknown>;
    allowedModels?: string[];
  };
}

/**
 * Mint a key in one PUT.
 *
 * `key` is the exact plaintext the customer will present (`zn-…`) — hashed
 * before it crosses the wire (`keyHash: "sha256:<hex>"`), so the gateway's
 * database never holds a usable credential. `token` in the result is the
 * resource id agentgateway generated; it is the ONLY identifier its
 * update/delete routes accept, and it is what we store in
 * `api_keys.litellm_key_hash` (column name kept; see migration doc).
 */
export async function generateKey(input: {
  key: string;
  keyAlias?: string;
  /** Portal user id (uuid), pinned into metadata for attribution. */
  userId?: string;
  /** Owning org id, pinned into metadata; the ledger joins on it. */
  organizationId?: string;
  models: string[];
  metadata?: Record<string, unknown>;
}): Promise<{ key: string; key_name: string; token: string; models: string[] }> {
  const keyHash = `sha256:${sha256Hex(input.key)}`;
  const body = await call<{ resources: KeyResource[] }>('/api/config/resources/llm.apiKey', {
    method: 'PUT',
    body: JSON.stringify({
      resources: [
        {
          value: {
            keyHash,
            metadata: {
              name: input.keyAlias ?? 'key',
              zaino_org_id: input.organizationId ?? '',
              zaino_user_id: input.userId ?? '',
              zaino_key_hash: sha256Hex(input.key),
              ...(input.metadata ?? {}),
            },
            allowedModels: withClaudeTwins(input.models),
          },
        },
      ],
    }),
  });

  const created = body.resources?.[0];
  if (!created?.id) {
    throw new AgentgatewayError('key create returned no resource id', 500, body);
  }
  return {
    key: input.key,
    key_name: input.keyAlias ?? 'key',
    token: created.id,
    models: input.models,
  };
}

/**
 * Create a key from a precomputed sha256 hex digest (the migration seed
 * path). Identical PUT to generateKey, but the caller already holds only
 * the hash — personal API keys were never stored in plaintext anywhere,
 * and the hash of the customer-presented `zn-` key is exactly what
 * agentgateway expects in `keyHash`.
 */
export async function createKeyByHash(input: {
  keyHashHex: string;
  name: string;
  metadata?: Record<string, unknown>;
  models: string[];
}): Promise<{ token: string }> {
  const body = await call<{ resources: KeyResource[] }>('/api/config/resources/llm.apiKey', {
    method: 'PUT',
    body: JSON.stringify({
      resources: [
        {
          value: {
            keyHash: `sha256:${input.keyHashHex}`,
            metadata: { name: input.name, ...(input.metadata ?? {}) },
            allowedModels: withClaudeTwins(input.models),
          },
        },
      ],
    }),
  });
  const created = body.resources?.[0];
  if (!created?.id) {
    throw new AgentgatewayError('key create (by hash) returned no resource id', 500, body);
  }
  return { token: created.id };
}

/** Every key the gateway knows, verbatim resources. */
export async function listKeys(): Promise<KeyResource[]> {
  const body = await call<{ resources: KeyResource[] }>('/api/config/resources/llm.apiKey');
  return body.resources ?? [];
}

/**
 * Push a new model allowlist onto one key.
 *
 * agentgateway updates REPLACE the record (metadata included), so this
 * reads the current record first and replays it with only `allowedModels`
 * changed. `[]` is deny-all, natively.
 */
export async function updateKey(token: string, limits: { models: string[] }): Promise<void> {
  const all = await listKeys();
  const current = all.find((r) => r.id === token);
  if (!current) {
    throw new AgentgatewayError(`llm.apiKey ${token} not found`, 404, null);
  }
  await call(`/api/config/resources/llm.apiKey/${encodeURIComponent(token)}`, {
    method: 'PUT',
    body: JSON.stringify({
      value: {
        keyHash: current.value.keyHash,
        // A record created with a raw `key` has no hash to replay; send the
        // hash of the metadata-bearing identity instead is wrong — fall back
        // to whatever credential form exists. Our own minting always hashes,
        // so this is only for hand-seeded rows.
        ...(current.value.keyHash ? {} : { key: current.value.key }),
        metadata: current.value.metadata ?? {},
        allowedModels: withClaudeTwins(limits.models),
      },
    }),
  });
}

/** Alias kept for the entitlement sync's vocabulary. */
export const updateKeyLimits = updateKey;

/**
 * Revoke a key. Deleting revokes immediately ("rejected on the next
 * request"); a second delete answers 404, treated here as success so
 * revoke stays idempotent from the portal's side.
 */
export async function deleteKey(token: string): Promise<void> {
  try {
    await call(`/api/config/resources/llm.apiKey/${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
  } catch (e) {
    if (e instanceof AgentgatewayError && e.status === 404) return;
    throw e;
  }
}

export async function getKeyInfo(token: string): Promise<{
  spend: number;
  max_budget: number | null;
  models?: string[];
  last_active?: string | null;
}> {
  const all = await listKeys();
  const found = all.find((r) => r.id === token);
  if (!found) {
    throw new AgentgatewayError(`llm.apiKey ${token} not found`, 404, null);
  }
  return {
    // No gateway-side spend counter is exposed per key; the ledger
    // (request_logs → usage_records) is the spend truth now.
    spend: 0,
    max_budget: null,
    models: withoutClaudeTwins(found.value.allowedModels ?? []),
    last_active: null,
  };
}

// ─────────────────────────────────────────────────────────────────────
//  Usage shaping (kept for scripts/tests that speak spend-log rows;
//  the collector itself reads request_logs via ./request-logs.ts)
// ─────────────────────────────────────────────────────────────────────

export { extractUsage, statusCodeForRow } from '@/lib/agentgateway/spend-row';

/**
 * Reconcile against the provider's own accounting (first-party Anthropic
 * keys only). A third-party reseller will not have this endpoint.
 */
export async function getProviderUsage(input: {
  startingAt: string;
  endingAt: string;
  bucketWidth?: '1m' | '1h' | '1d';
}): Promise<{ data: unknown[] } | null> {
  const base = process.env.UPSTREAM_BASE_URL ?? '';
  if (base !== 'https://api.anthropic.com') return null;

  const q = new URLSearchParams({
    starting_at: input.startingAt,
    ending_at: input.endingAt,
    bucket_width: input.bucketWidth ?? '1d',
  });

  const res = await fetch(`https://api.anthropic.com/v1/organizations/usage_report/messages?${q}`, {
    headers: {
      'x-api-key': process.env.UPSTREAM_API_KEY ?? '',
      'anthropic-version': '2023-06-01',
    },
    signal: AbortSignal.timeout(90_000),
  });

  if (!res.ok) return null;
  return res.json() as Promise<{ data: unknown[] }>;
}
