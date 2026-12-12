/**
 * Webhook storage: the endpoint row and the delivery ledger.
 *
 * Nothing here signs or sends; that is `deliver.ts`. This module owns the
 * two writes that must be atomic and idempotent:
 *
 *   - upserting the endpoint (rotating the secret only when asked),
 *   - enqueueing one event with ON CONFLICT DO NOTHING, which is the
 *     entire dedupe story (UNIQUE (organization_id, event_id)).
 */

import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { buildPayload, type WebhookEvent } from './events';

export interface OrgWebhookView {
  url: string;
  events: string[];
  active: boolean;
  hasSecret: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A fresh signing secret: 32 random bytes, hex. Never logged. */
export function newWebhookSecret(): string {
  return randomBytes(32).toString('hex');
}

export async function getOrgWebhook(organizationId: string): Promise<OrgWebhookView | null> {
  const rows = (await db.execute(sql`
    SELECT url, events, active, (secret IS NOT NULL) AS has_secret,
           created_at, updated_at
      FROM org_webhooks
     WHERE organization_id = ${organizationId}::uuid
     LIMIT 1
  `)) as unknown as {
    url: string;
    events: string[];
    active: boolean;
    has_secret: boolean;
    created_at: Date | string;
    updated_at: Date | string;
  }[];
  const row = rows[0];
  if (!row) return null;
  return {
    url: row.url,
    events: row.events,
    active: row.active,
    hasSecret: row.has_secret,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export interface UpsertWebhookInput {
  url: string;
  events?: string[];
  active?: boolean;
  /** Force a new secret even when one exists. */
  rotateSecret?: boolean;
}

export interface UpsertWebhookResult {
  webhook: OrgWebhookView;
  /**
   * The plaintext secret, present ONLY when it was just generated (first
   * creation or a rotation). It is never readable again.
   */
  secret: string | null;
}

export async function upsertOrgWebhook(
  organizationId: string,
  input: UpsertWebhookInput,
): Promise<UpsertWebhookResult> {
  const candidate = newWebhookSecret();
  // Events travel as a comma-joined string, not a JS array: drizzle expands
  // an array parameter into `($1, $2)`, which Postgres reads as a `record`
  // and refuses to cast to text[] ("cannot cast type record to text[]",
  // measured in production on the first PUT). The vocabulary is a closed set
  // of dotted names, so no element can contain the separator.
  const events = (
    input.events ?? ['quota.threshold', 'quota.exhausted', 'period.renewed']
  ).join(',');
  // Generated for every call, used only when the CASE below keeps it. That
  // keeps one INSERT statement for both paths (no read-then-write race).
  const rows = (await db.execute(sql`
    INSERT INTO org_webhooks (organization_id, url, secret, events, active)
    VALUES (
      ${organizationId}::uuid,
      ${input.url},
      ${candidate},
      string_to_array(${events}, ',')::text[],
      ${input.active ?? true}
    )
    ON CONFLICT (organization_id) DO UPDATE
       SET url        = EXCLUDED.url,
           events     = EXCLUDED.events,
           active     = EXCLUDED.active,
           secret     = CASE WHEN ${input.rotateSecret === true}
                             THEN EXCLUDED.secret ELSE org_webhooks.secret END,
           updated_at = now()
    RETURNING url, events, active, created_at, updated_at,
              (secret = ${candidate}) AS rotated
  `)) as unknown as {
    url: string;
    events: string[];
    active: boolean;
    created_at: Date | string;
    updated_at: Date | string;
    rotated: boolean;
  }[];

  const row = rows[0]!;
  return {
    webhook: {
      url: row.url,
      events: row.events,
      active: row.active,
      hasSecret: true,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    },
    secret: row.rotated ? candidate : null,
  };
}

/** Stop delivering without destroying the history. Returns false if none. */
export async function deactivateOrgWebhook(organizationId: string): Promise<boolean> {
  const rows = (await db.execute(sql`
    UPDATE org_webhooks
       SET active = false, updated_at = now()
     WHERE organization_id = ${organizationId}::uuid
       AND active = true
    RETURNING organization_id
  `)) as unknown as { organization_id: string }[];
  return rows.length > 0;
}

/**
 * Insert one event for delivery, if the org has an active endpoint that
 * subscribed to it. Returns true when a row was actually created.
 *
 * The payload is built here, once, so the bytes the receiver verifies are
 * exactly the bytes stored in the ledger.
 */
export async function enqueueEvent(
  organizationId: string,
  event: WebhookEvent,
  eventId: string,
  data: Record<string, unknown>,
  now: Date = new Date(),
): Promise<boolean> {
  const payload = JSON.stringify(buildPayload(event, eventId, data, now));
  const rows = (await db.execute(sql`
    INSERT INTO webhook_deliveries (organization_id, event_id, event, payload)
    SELECT w.organization_id, ${eventId}, ${event}, ${payload}::jsonb
      FROM org_webhooks w
     WHERE w.organization_id = ${organizationId}::uuid
       AND w.active
       AND ${event} = ANY(w.events)
    ON CONFLICT (organization_id, event_id) DO NOTHING
    RETURNING id
  `)) as unknown as { id: string }[];
  return rows.length > 0;
}
