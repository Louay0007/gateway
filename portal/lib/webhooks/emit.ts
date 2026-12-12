/**
 * webhook_events — turn plan state into the events a customer subscribed to.
 *
 * THE SOURCE IS THE WALL, NOT A SECOND QUERY. Each endpoint's org goes
 * through `getAllowedModels()`, the same function the gateway enforcement and
 * the dashboard read. A webhook that said "80% used" while the wall refused at
 * a different number would be worse than no webhook, so this module
 * deliberately owns no counting SQL of its own.
 *
 * THREE EVENTS:
 *   quota.threshold  every configured threshold the period has crossed.
 *   quota.exhausted  the API prompt allowance is spent.
 *   period.renewed   a new subscription period started.
 *
 * Unlike the email job, EVERY crossed threshold is emitted in one pass, not
 * only the highest. Email protects an inbox; a webhook receiver is software
 * and expects each event it subscribed to, with the ledger's UNIQUE
 * (organization_id, event_id) absorbing repeats. `period.renewed` is skipped
 * for a period that began before the endpoint existed: an endpoint created
 * mid-period did not observe a renewal, and telling it otherwise on its first
 * tick would be a false event.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { getAllowedModels } from '@/lib/entitlements/allowed-models';
import { quotaPercent } from '@/lib/dashboard/quota-tone';
import { log } from '@/lib/log';
import { eventIdFor } from './events';
import { enqueueEvent } from './store';

export interface WebhookEmitResult {
  endpoints: number;
  emitted: number;
  failed: number;
}

const DEFAULT_THRESHOLDS = [80, 95];

function thresholdsFrom(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_THRESHOLDS];
  const clean = raw
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v) && v >= 1 && v <= 99);
  return clean.length > 0 ? [...new Set(clean)].sort((a, b) => a - b) : [...DEFAULT_THRESHOLDS];
}

export async function emitWebhookEvents(now: Date = new Date()): Promise<WebhookEmitResult> {
  const result: WebhookEmitResult = { endpoints: 0, emitted: 0, failed: 0 };

  const hooks = (await db.execute(sql`
    SELECT w.organization_id, w.created_at, p.quota_thresholds
      FROM org_webhooks w
      LEFT JOIN org_alert_prefs p ON p.organization_id = w.organization_id
     WHERE w.active = true
  `)) as unknown as {
    organization_id: string;
    created_at: Date | string;
    quota_thresholds: unknown;
  }[];

  for (const hook of hooks) {
    result.endpoints++;
    try {
      const wall = await getAllowedModels(hook.organization_id);
      if (!wall.period) continue;

      const period = {
        start: wall.period.start.toISOString(),
        end: wall.period.end.toISOString(),
      };
      const base = {
        organization_id: hook.organization_id,
        plan_code: wall.planCode,
        plan_kind: wall.kind,
        period,
      };

      // ── period.renewed ─────────────────────────────────────────────
      // Only for a live entitlement, and only for a period that started
      // after the endpoint did (see the file header).
      const endpointSince = new Date(hook.created_at).getTime();
      if (
        (wall.kind === 'paid' || wall.kind === 'trial') &&
        Number.isFinite(endpointSince) &&
        wall.period.start.getTime() >= endpointSince
      ) {
        const id = eventIdFor('period.renewed', wall.period.start);
        if (await enqueueEvent(hook.organization_id, 'period.renewed', id, base, now)) {
          result.emitted++;
        }
      }

      // ── quota.* ────────────────────────────────────────────────────
      // No prompt wall (pinned pre-0061 terms) means no quota event: there
      // is no number the customer could be warned about.
      if (wall.promptLimit === null || wall.promptsUsed === null) continue;

      const used = wall.promptsUsed;
      const limit = wall.promptLimit;
      const pct = quotaPercent(used, limit);
      const prompts = {
        used,
        limit,
        remaining: Math.max(0, limit - used),
      };

      for (const threshold of thresholdsFrom(hook.quota_thresholds)) {
        if (pct < threshold) continue;
        const id = eventIdFor('quota.threshold', wall.period.start, threshold);
        if (
          await enqueueEvent(
            hook.organization_id,
            'quota.threshold',
            id,
            { ...base, prompts, threshold, percent: pct },
            now,
          )
        ) {
          result.emitted++;
        }
      }

      if (used >= limit) {
        const id = eventIdFor('quota.exhausted', wall.period.start);
        if (
          await enqueueEvent(
            hook.organization_id,
            'quota.exhausted',
            id,
            {
              ...base,
              prompts,
              percent: pct,
              models: { chat: wall.chatModels, api: wall.apiModels },
            },
            now,
          )
        ) {
          result.emitted++;
        }
      }
    } catch (e) {
      result.failed++;
      log.error('webhook_events: org failed', {
        organizationId: hook.organization_id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}
