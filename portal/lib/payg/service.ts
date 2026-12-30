/**
 * Pay-as-you-go top-ups — the write/read service.
 *
 * THE PRODUCT. A customer finishes the month's prompts, taps a pack in
 * the dashboard, and WhatsApp opens with the pack already named. Staff
 * confirm the payment and grant the pack from the console. The grant
 * adds the pack's prompts to the plan allowance until the period ends —
 * the wall reads `prompt_topups` on every pass, so no sync job is needed.
 *
 * `expiresAt` is the subscription's current period end at grant time:
 * a top-up belongs to the month it was bought in and never leaks into the
 * next one. If the period end is unknown (no subscription row), the pack
 * lasts one month from the grant.
 */

import { and, eq, gt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { promptTopups, subscriptions } from '@/db/schema';
import { appendAudit } from '@/lib/audit';
import { log } from '@/lib/log';
import { packById, type PaygPack } from './policy';

export interface TopupRow {
  id: string;
  organizationId: string;
  prompts: number;
  priceTndMillimes: number;
  status: string;
  grantedBy: string;
  createdAt: string;
  expiresAt: string;
}

export interface GrantResult {
  ok: boolean;
  error?: 'invalid_pack' | 'org_not_found' | 'conflict';
  message?: string;
  topup?: TopupRow;
}

/** Sum of prompts from active, unexpired top-ups for an org. */
export async function activeTopupPrompts(organizationId: string, now = new Date()): Promise<number> {
  const rows = (await db.execute(sql`
    SELECT COALESCE(SUM(prompts), 0)::int AS prompts
      FROM prompt_topups
     WHERE organization_id = ${organizationId}::uuid
       AND status = 'active'
       AND expires_at > ${now.toISOString()}::timestamptz
  `)) as unknown as { prompts: number }[];
  const n = Number(rows[0]?.prompts ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Every top-up for an org, newest first. */
export async function listTopups(organizationId: string): Promise<TopupRow[]> {
  const rows = await db.query.promptTopups.findMany({
    where: eq(promptTopups.organizationId, organizationId),
    orderBy: (t, { desc }) => [desc(t.createdAt)],
  });
  return rows.map((r) => ({
    id: r.id,
    organizationId: r.organizationId,
    prompts: r.prompts,
    priceTndMillimes: r.priceTndMillimes,
    status: r.status,
    grantedBy: r.grantedBy,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  }));
}

/** Grant a pack to an org. The pack must be one of `PAYG_PACKS`. */
export async function grantTopup(
  organizationId: string,
  packId: string,
  staffId: string,
): Promise<GrantResult> {
  const pack: PaygPack | null = packById(packId);
  if (!pack) {
    return { ok: false, error: 'invalid_pack', message: 'That pack does not exist.' };
  }

  const sub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.organizationId, organizationId),
    orderBy: (t, { desc }) => [desc(t.updatedAt)],
  });
  if (!sub) {
    return { ok: false, error: 'org_not_found', message: 'That account has no subscription.' };
  }

  const expiresAt =
    sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > Date.now()
      ? sub.currentPeriodEnd
      : new Date(Date.now() + 30 * 86_400_000);

  const [row] = await db
    .insert(promptTopups)
    .values({
      organizationId,
      prompts: pack.prompts,
      priceTndMillimes: pack.priceTndMillimes,
      status: 'active',
      grantedBy: staffId,
      expiresAt,
    })
    .returning();

  if (!row) {
    log.error('payg: grant returned no row', { organizationId, packId });
    return { ok: false, error: 'conflict', message: 'The top-up could not be saved.' };
  }

  await appendAudit({
    actorType: 'system',
    actorId: staffId,
    organizationId,
    action: 'prompt_topup.granted',
    targetType: 'prompt_topup',
    targetId: row.id,
    after: {
      packId: pack.id,
      prompts: pack.prompts,
      priceTndMillimes: pack.priceTndMillimes,
      expiresAt: row.expiresAt.toISOString(),
    },
  });

  return {
    ok: true,
    topup: {
      id: row.id,
      organizationId: row.organizationId,
      prompts: row.prompts,
      priceTndMillimes: row.priceTndMillimes,
      status: row.status,
      grantedBy: row.grantedBy,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    },
  };
}
