/**
 * webhook_deliveries — POST each due event, sign it, retry with backoff.
 *
 * THE LEASE IS THE CONCURRENCY CONTROL. A row is claimed by pushing
 * `next_attempt_at` ten minutes into the future inside the same statement
 * that selects it (FOR UPDATE SKIP LOCKED). Two runners therefore never see
 * the same row, and a runner killed mid-send costs one retry at lease
 * expiry rather than a double delivery... unless the POST succeeded and the
 * process died before recording it. That residual is why the payload
 * carries a stable `id`: the receiver's dedupe is the last line, and the
 * docs say so instead of promising exactly-once.
 *
 * NO REDIRECTS. `redirect: 'manual'` is part of the security boundary: the
 * URL was checked as literal (lib/webhooks/events.ts), and following a 302
 * would let the receiver redirect us to an internal address the check
 * refused. A 3xx is a failed attempt.
 *
 * NO SECRET IN LOGS. The URL host is logged, the secret never is.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { log } from '@/lib/log';
import { retryDelayMs } from './events';
import { signPayload, DELIVERY_HEADER, EVENT_HEADER, EVENT_ID_HEADER, SIGNATURE_HEADER } from './sign';

export interface WebhookDeliveryResult {
  claimed: number;
  delivered: number;
  retried: number;
  failed: number;
}

/** Longer than the 5 s request timeout, so a slow send is not claimed twice. */
const LEASE_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_PER_PASS = 20;

interface ClaimedRow {
  id: string;
  organization_id: string;
  event_id: string;
  event: string;
  payload: unknown;
  attempts: number;
  url: string;
  secret: string;
}

export async function deliverWebhooks(): Promise<WebhookDeliveryResult> {
  const result: WebhookDeliveryResult = { claimed: 0, delivered: 0, retried: 0, failed: 0 };

  const claimed = (await db.execute(sql`
    UPDATE webhook_deliveries d
       SET next_attempt_at = now() + (${LEASE_MS} * interval '1 millisecond')
      FROM org_webhooks w
     WHERE w.organization_id = d.organization_id
       AND w.active
       AND d.id IN (
         SELECT d2.id
           FROM webhook_deliveries d2
          WHERE d2.status = 'pending'
            AND d2.next_attempt_at <= now()
            AND EXISTS (
              SELECT 1 FROM org_webhooks w2
               WHERE w2.organization_id = d2.organization_id AND w2.active
            )
          ORDER BY d2.next_attempt_at ASC
          LIMIT ${MAX_PER_PASS}
          FOR UPDATE SKIP LOCKED
       )
    RETURNING d.id, d.organization_id, d.event_id, d.event, d.payload,
              d.attempts, w.url, w.secret
  `)) as unknown as ClaimedRow[];

  result.claimed = claimed.length;

  for (const row of claimed) {
    const body = JSON.stringify(row.payload);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signPayload(row.secret, body, timestamp);
    const attempt = row.attempts + 1;

    let status: number | null = null;
    let error: string | null = null;
    try {
      const res = await fetch(row.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Zaino-Webhooks/1',
          [SIGNATURE_HEADER]: signature,
          [EVENT_HEADER]: row.event,
          [EVENT_ID_HEADER]: row.event_id,
          [DELIVERY_HEADER]: row.id,
        },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      status = res.status;
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        error = `HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`;
      }
    } catch (e) {
      error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    }

    if (status !== null && status >= 200 && status < 300) {
      await db.execute(sql`
        UPDATE webhook_deliveries
           SET status = 'delivered', attempts = ${attempt},
               response_status = ${status}, last_error = NULL,
               delivered_at = now()
         WHERE id = ${row.id}::uuid
      `);
      result.delivered++;
      log.info('webhook delivered', {
        organizationId: row.organization_id,
        event: row.event,
        eventId: row.event_id,
        status,
      });
      continue;
    }

    const delay = retryDelayMs(attempt);
    if (delay === null) {
      await db.execute(sql`
        UPDATE webhook_deliveries
           SET status = 'failed', attempts = ${attempt},
               response_status = ${status}, last_error = ${error}
         WHERE id = ${row.id}::uuid
      `);
      result.failed++;
      log.error('webhook failed permanently', {
        organizationId: row.organization_id,
        event: row.event,
        eventId: row.event_id,
        attempts: attempt,
        error,
      });
    } else {
      await db.execute(sql`
        UPDATE webhook_deliveries
           SET status = 'pending', attempts = ${attempt},
               response_status = ${status}, last_error = ${error},
               next_attempt_at = now() + (${delay} * interval '1 millisecond')
         WHERE id = ${row.id}::uuid
      `);
      result.retried++;
      log.warn('webhook retry scheduled', {
        organizationId: row.organization_id,
        event: row.event,
        eventId: row.event_id,
        attempt,
        error,
      });
    }
  }

  return result;
}
