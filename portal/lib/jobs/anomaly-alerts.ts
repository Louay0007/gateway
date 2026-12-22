/**
 * detect_anomalies — the money-risk signals send_alerts does not cover.
 *
 * send_alerts (0004) watches the SYSTEM: a lagging collector, a failed
 * entitlement push, a job error. This job watches the CUSTOMERS, for the
 * patterns that cost money quietly and are invisible in an individual
 * dashboard:
 *
 * The first two signals this job shipped with — a mule phone shared across
 * orgs, and a burst of rejected payment proofs — read the manual payment
 * table. That rail and its table were deleted on 2026-12-13 (migration 0070), so those
 * two are retired rather than approximated: the card rail's payer identity
 * lives at the payment processor, and a local heuristic over what is left would flag nothing
 * while claiming coverage.
 *
 *   3. HARD-CAP BREACH — an org whose customer cost for the current
 *      period already exceeds its plan's hard cap. This MUST be
 *      impossible: the gateway budget is set to hard_cap / multiplier.
 *      Seeing it means the limiter did not hold, which is a live money
 *      leak, not a billing curiosity.
 *
 *   4. LARGE SINGLE REQUEST — one request that cost more than a normal
 *      month. Usually a runaway prompt; sometimes a fat-fingered model
 *      id.
 *
 * DEDUPE is per-finding, keyed by a stable name in `system_alerts`, so a
 * standing condition emails once and a cleared one emails a recovery.
 * Every pass sends at most TWO mails (a digest of new/changed findings,
 * and a digest of recoveries) — per-finding mail gets muted, and a muted
 * channel is a missing channel.
 */

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { systemAlerts } from '@/db/schema';
import { sendEmail } from '@/lib/email';
import { logoAttachments, textToHtml, wrapEmail } from '@/lib/email/layout';
import { log } from '@/lib/log';

/** Rejections in 24h before an org is worth a look. */
/** Customer cost (cents) of a single request that warrants a look. */
const LARGE_REQUEST_CENTS = 2500;

const PREFIX = 'anomaly:';

interface Finding {
  /** Stable dedupe key; also the system_alerts.name. */
  name: string;
  /** Human line for the digest. */
  message: string;
}

async function opsRecipients(): Promise<string[]> {
  return (process.env.OPS_ALERT_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function collectFindings(): Promise<Finding[]> {
  const findings: Finding[] = [];

  // ── 1. Manual rail retired ───────────────────────────────────────────
  //
  // The sender-phone mule signal and the rejected-proof burst both read
  // the manual payment table, which was dropped with its rail on 2026-12-13
  // (0070).
  // There is no local payment record left to correlate, so the honest move is
  // to stop guessing rather than to invent a proxy: a "suspicious phone"
  // heuristic over audit rows would flag nothing and claim it was watching.
  //
  // The card rail's equivalents are provider-side (the processor owns the payer), and
  // the local signals that remain are below.

  // ── 3. Hard-cap breach (the limiter did not hold) ────────────────────
  const breaches = (await db.execute(sql`
    SELECT ur.organization_id AS org_id, o.name AS org_name,
           sum(ur.cost_customer_usd)::float8 AS cost_usd,
           p.hard_cap_cents AS cap_cents
      FROM usage_records ur
      JOIN subscriptions s
        ON s.organization_id = ur.organization_id
       AND s.status IN ('active', 'past_due', 'paused')
      JOIN plans p ON p.id = s.plan_id
      JOIN organizations o ON o.id = ur.organization_id
     WHERE p.hard_cap_cents IS NOT NULL
       AND ur.occurred_at >= COALESCE(s.current_period_start, date_trunc('month', now()))
     GROUP BY ur.organization_id, o.name, p.hard_cap_cents
    HAVING sum(ur.cost_customer_usd) * 100 > p.hard_cap_cents
  `)) as unknown as { org_id: string; org_name: string; cost_usd: number; cap_cents: number }[];
  for (const r of breaches) {
    findings.push({
      name: `${PREFIX}cap_breach:${r.org_id}`,
      message: `${r.org_name} (${r.org_id}) spent $${Number(r.cost_usd).toFixed(2)} against a $${(Number(r.cap_cents) / 100).toFixed(2)} hard cap — gateway limiter did not hold`,
    });
  }

  // ── 4. A single very large request ───────────────────────────────────
  const big = (await db.execute(sql`
    SELECT ur.id AS usage_id, ur.organization_id AS org_id, o.name AS org_name,
           ur.model, ur.cost_customer_usd::float8 AS cost_usd
      FROM usage_records ur
      JOIN organizations o ON o.id = ur.organization_id
     WHERE ur.occurred_at > now() - interval '24 hours'
       AND ur.cost_customer_usd * 100 >= ${LARGE_REQUEST_CENTS}
     ORDER BY ur.cost_customer_usd DESC
     LIMIT 50
  `)) as unknown as {
    usage_id: number;
    org_id: string;
    org_name: string;
    model: string;
    cost_usd: number;
  }[];
  for (const r of big) {
    findings.push({
      name: `${PREFIX}large_request:${r.usage_id}`,
      message: `${r.org_name} (${r.org_id}) had a single ${r.model} request costing $${Number(r.cost_usd).toFixed(2)}`,
    });
  }

  return findings.sort((a, b) => a.name.localeCompare(b.name));
}

export async function detectAnomalies(): Promise<{
  findings: number;
  newOrChanged: number;
  recovered: number;
  emailed: boolean;
}> {
  const findings = await collectFindings();
  const current = new Map(findings.map((f) => [f.name, f]));

  const existing = await db
    .select()
    .from(systemAlerts)
    .where(sql`${systemAlerts.name} LIKE ${PREFIX + '%'}`);

  const newOrChanged: Finding[] = [];
  for (const f of findings) {
    const prev = existing.find((e) => e.name === f.name);
    if (!prev || prev.lastState !== f.message) newOrChanged.push(f);
  }
  const recovered = existing.filter((e) => !current.has(e.name));

  // Persist the new state for every current finding (cheap upsert), so a
  // repeated pass is silent.
  for (const f of findings) {
    await db
      .insert(systemAlerts)
      .values({ name: f.name, lastState: f.message })
      .onConflictDoUpdate({
        target: systemAlerts.name,
        set: { lastState: f.message },
      });
  }
  for (const r of recovered) {
    await db.delete(systemAlerts).where(sql`${systemAlerts.name} = ${r.name}`);
  }

  const recipients = await opsRecipients();
  let emailed = false;

  if ((newOrChanged.length || recovered.length) && recipients.length > 0) {
    const sections: string[] = [];
    if (newOrChanged.length) {
      sections.push(
        `${newOrChanged.length} signal(s) need attention:\n` +
          newOrChanged.map((f) => `  • ${f.message}`).join('\n'),
      );
    }
    if (recovered.length) {
      sections.push(
        `${recovered.length} signal(s) cleared:\n` +
          recovered.map((r) => `  • ${r.lastState}`).join('\n'),
      );
    }
    try {
      const alertText = sections.join('\n\n') + '\n\n—\nSent by the detect_anomalies job.';
      await sendEmail({
        to: recipients[0]!,
        subject: newOrChanged.length
          ? '[gateway] anomaly signals need attention'
          : '[gateway] anomaly signals cleared',
        text: alertText,
        html: wrapEmail(textToHtml(alertText)),
        attachments: logoAttachments(),
      });
      emailed = true;
    } catch (e) {
      log.error('detect_anomalies: delivery failed', {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  if (newOrChanged.length || recovered.length) {
    log.warn('detect_anomalies: state changed', {
      findings: findings.length,
      newOrChanged: newOrChanged.length,
      recovered: recovered.length,
      emailed,
    });
  }

  return {
    findings: findings.length,
    newOrChanged: newOrChanged.length,
    recovered: recovered.length,
    emailed,
  };
}
