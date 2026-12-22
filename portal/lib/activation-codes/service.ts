/**
 * Activation codes — the write/read service.
 *
 * THE PRODUCT. A Zaino Pro or Zaino Max MONTHLY membership is sold over
 * WhatsApp. Staff create a single-use code in the console, send it to the
 * customer in the chat, and the customer applies it at /dashboard/redeem.
 * The code:
 *
 *   - starts the month at the moment it is APPLIED (never at creation);
 *   - lasts exactly one month, clamped to the month's last day
 *     (`periodFor('month')` → `addMonthsClamped`);
 *   - is usable once — the redemption is ONE atomic
 *     `UPDATE … WHERE used_at IS NULL RETURNING` inside a transaction;
 *   - is valid only for the org that applies it (and the account it was
 *     optionally pre-assigned to);
 *   - is refused while a paid month is still running (`active_plan`) so a
 *     purchased month is never swallowed by the running one;
 *   - is stored only as a SHA-256 hash; the plaintext is returned ONCE at
 *     creation and is never readable again.
 *
 * WHY NOT `grantPlan`. A grant activates an org immediately — the operator
 * knows the org at sale time. Here the operator does NOT know the org at
 * sale time (the code is sent in a chat) and the customer chooses when the
 * month starts. So this is its own write path, but it ENDS in the same
 * non-negotiable call every billing transition ends in:
 * `syncOrganizationEntitlements()`. Writing the subscription row alone
 * changes the dashboard and nothing about what the gateway allows.
 *
 * THE AUDIT ROW IS `subscription.admin_granted` with `after.via =
 * 'activation_code'`, `after.codeId`, `after.hint`. Payments history
 * (`lib/admin/payments.ts`), the org detail (`lib/admin/orgs.ts`) and the
 * invoice scan (`lib/invoices/data.ts`) all scan exactly that action, so a
 * code activation is a numbered invoice and a payment row like any other
 * grant — no new action name to teach four queries.
 *
 * NO DELETE. A code is voided (`active = false`) and keeps its row forever;
 * a redeemed code cannot be voided (it is history). The code's row IS the
 * redemption record — a single-use code needs no redemptions table.
 */

import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { activationCodes, organizations, plans, subscriptions } from '@/db/schema';
import { appendAudit } from '@/lib/audit';
import { syncOrganizationEntitlements } from '@/lib/entitlements/sync';
import { log } from '@/lib/log';
import {
  MAX_BATCH,
  decideRedemption,
  generateCode,
  hashCode,
  hintFor,
  isChoosablePlanCode,
  isRedeemablePlan,
  normalizeCode,
  periodFromRedemption,
  type RedemptionVerdict,
} from './policy';

export type ActivationError =
  | 'invalid_code'
  | 'code_void'
  | 'code_used'
  | 'assigned_other'
  | 'active_plan'
  | 'plan_not_eligible'
  | 'org_not_found'
  | 'no_such_plan'
  | 'plan_not_allowed'
  | 'assigned_org_not_found'
  | 'validation'
  | 'conflict'
  | 'not_found'
  | 'already_used';

export interface RedeemResult {
  ok: boolean;
  error?: ActivationError;
  message?: string;
  planCode?: string;
  planName?: string;
  periodStart?: string;
  periodEnd?: string;
  syncOk?: boolean;
  syncError?: string | null;
}

export interface CreateResult {
  ok: boolean;
  error?: ActivationError;
  message?: string;
  /** The plaintext, returned ONCE at creation. Never stored, never returned again. */
  codes?: { id: string; code: string }[];
  planCode?: string;
  planName?: string;
}

// ───────────────────────────────────────────────────────────────────────
//  Redemption — the customer path
// ───────────────────────────────────────────────────────────────────────

const REDEEM_MESSAGE: Record<ActivationError, string> = {
  invalid_code: 'That code is not valid. Check for typos and try again.',
  code_void: 'This code has been cancelled and no longer works.',
  code_used: 'This code has already been used.',
  assigned_other: 'This code is reserved for another account.',
  active_plan: 'Your plan is already active. Keep this code for your next month.',
  plan_not_eligible: 'This code is not for a plan that can be activated this way.',
  org_not_found: 'Your account cannot activate a plan.',
  no_such_plan: 'That code is not valid. Check for typos and try again.',
  plan_not_allowed: 'Activation codes exist only for Zaino Pro and Zaino Max monthly plans.',
  assigned_org_not_found: 'That account does not exist.',
  validation: 'Please enter a valid code.',
  conflict: 'That action could not be completed.',
  not_found: 'That code does not exist.',
  already_used: 'This code has already been used and cannot be changed.',
};

function verdictError(v: Exclude<RedemptionVerdict, 'ok'>): ActivationError {
  switch (v) {
    case 'invalid_code':
      return 'invalid_code';
    case 'code_void':
      return 'code_void';
    case 'code_used':
      return 'code_used';
    case 'assigned_other':
      return 'assigned_other';
    case 'active_plan':
      return 'active_plan';
    case 'plan_not_eligible':
      return 'plan_not_eligible';
  }
}

/**
 * Redeem a code for `orgId` by `userId`.
 *
 * The pre-check (`decideRedemption`) runs AFTER the code row is locked
 * (`FOR UPDATE`) inside the transaction, so the verdict the customer gets
 * is the verdict the atomic UPDATE then confirms — never a race between
 * reading and writing. The UPDATE itself carries `used_at IS NULL` again as
 * the last line of defence.
 */
export async function redeemActivationCode(
  userId: string,
  orgId: string,
  rawCode: string,
): Promise<RedeemResult> {
  const normalised = normalizeCode(rawCode);
  const hash = hashCode(normalised);

  let outcome:
    | {
        ok: true;
        codeId: string;
        hint: string;
        planCode: string;
        planName: string;
        periodStart: Date;
        periodEnd: Date;
        subscriptionId: string;
        before: { planCode: string | null; status: string | null };
      }
    | { ok: false; error: ActivationError }
    | null = null;

  try {
    outcome = await db.transaction(async (tx) => {
      // 1. Lock the code row and the org's subscription row so no other
      //    redemption of this code and no concurrent subscription write can
      //    interleave. A raw FOR UPDATE on the code, then read the code.
      const codeRows = (await tx.execute(sql`
        SELECT id::text, active, used_at, assigned_organization_id::text AS assigned_organization_id,
               plan_id::text, created_at, hint
          FROM activation_codes
         WHERE code_hash = ${hash}
         LIMIT 1
         FOR UPDATE
      `)) as unknown as {
        id: string;
        active: boolean;
        used_at: Date | string | null;
        assigned_organization_id: string | null;
        plan_id: string;
        created_at: Date | string;
        hint: string;
      }[];
      const code = codeRows[0];
      if (!code) return { ok: false as const, error: 'invalid_code' as const };

      // 2. The org must exist and not be deleted.
      const org = await tx.query.organizations.findFirst({
        where: eq(organizations.id, orgId),
        columns: { id: true, status: true },
      });
      if (!org || org.status === 'deleted') {
        return { ok: false as const, error: 'org_not_found' as const };
      }

      // 3. The code's plan must still be a Pro/Max monthly plan (a plan row
      //    could have been edited since creation).
      const plan = await tx.query.plans.findFirst({ where: eq(plans.id, code.plan_id) });
      if (!plan || !isRedeemablePlan(plan)) {
        return { ok: false as const, error: 'plan_not_eligible' as const };
      }

      // 4. The org's subscription row, chosen the way the entitlement sync
      //    chooses it (live first, then most recent) and locked.
      const subRows = (await tx.execute(sql`
        SELECT id::text, status::text AS status, current_period_end
          FROM subscriptions
         WHERE organization_id = ${orgId}::uuid
         ORDER BY (status IN ('trialing','active','past_due','paused')) DESC, updated_at DESC
         LIMIT 1
         FOR UPDATE
      `)) as unknown as { id: string; status: string; current_period_end: Date | string | null }[];
      const sub = subRows[0] ?? null;

      // 5. The pure verdict — the same table the unit test pins.
      const verdict = decideRedemption({
        code: {
          active: Boolean(code.active),
          usedAt: code.used_at,
          assignedOrganizationId: code.assigned_organization_id,
        },
        orgId,
        plan: { code: plan.code, interval: plan.interval },
        subscription: sub ? { status: sub.status, currentPeriodEnd: sub.current_period_end } : null,
        now: new Date(),
      });
      if (verdict !== 'ok') {
        return { ok: false as const, error: verdictError(verdict) };
      }

      // 6. Open the month: NOW → one month later clamped.
      const now = new Date();
      const { start, end } = periodFromRedemption(now);

      // 7. Single-use guard: the atomic claim. Zero rows = lost a race.
      const claimed = (await tx.execute(sql`
        UPDATE activation_codes
           SET used_at = ${now.toISOString()}::timestamptz,
               used_by_organization_id = ${orgId}::uuid,
               used_by_user_id = ${userId}::uuid,
               period_start = ${start.toISOString()}::timestamptz,
               period_end = ${end.toISOString()}::timestamptz
         WHERE id = ${code.id}::uuid
           AND used_at IS NULL
           AND active = TRUE
           AND (assigned_organization_id IS NULL OR assigned_organization_id = ${orgId}::uuid)
         RETURNING id::text
      `)) as unknown as { id: string }[];
      if (!claimed[0]) {
        return { ok: false as const, error: 'code_used' as const };
      }

      // 8. The subscription row: mutate in place (one row per org; a
      //    cancelled/trialing/lapsed row is the same row), or insert the
      //    first one. Same columns as `grantPlan` writes.
      const values = {
        planId: plan.id,
        status: 'active' as const,
        currentPeriodStart: start,
        currentPeriodEnd: end,
        cancelAtPeriodEnd: false,
        trialEnd: null,
        dailyQuota: false,
        updatedAt: now,
      };
      const before = { planCode: (await planCodeById(tx, sub ? sub.id : null)) ?? null, status: sub?.status ?? null };

      let subscriptionId: string;
      if (sub) {
        await tx.update(subscriptions).set(values).where(eq(subscriptions.id, sub.id));
        subscriptionId = sub.id;
      } else {
        const [inserted] = await tx
          .insert(subscriptions)
          .values({ organizationId: orgId, ...values })
          .returning({ id: subscriptions.id });
        subscriptionId = inserted!.id;
      }

      return {
        ok: true as const,
        codeId: code.id,
        hint: code.hint,
        planCode: plan.code,
        planName: plan.name,
        periodStart: start,
        periodEnd: end,
        subscriptionId,
        before,
      };
    });
  } catch (err) {
    log.error('activation code redemption transaction failed', { orgId, error: String(err) });
    return { ok: false, error: 'conflict', message: REDEEM_MESSAGE.conflict };
  }

  if (!outcome) return { ok: false, error: 'conflict', message: REDEEM_MESSAGE.conflict };
  if (!outcome.ok) {
    return {
      ok: false,
      error: outcome.error,
      message: REDEEM_MESSAGE[outcome.error] ?? REDEEM_MESSAGE.validation,
    };
  }

  // 9. The row is committed. Push to the gateway; a failure is reported,
  //    never rolled back (the hourly reconcile job repairs it). The sync
  //    itself can THROW when the gateway admin API is unreachable (e.g.
  //    `orgGatewayKeys`), so it is caught here — a throw after the commit
  //    would answer the customer 500 for a month that IS active.
  let sync: { ok: boolean; error?: string | null } = { ok: false, error: 'sync threw' };
  try {
    sync = await syncOrganizationEntitlements(orgId, 'activation_code_redeemed');
  } catch (err) {
    log.warn('activation code entitlement sync threw', { orgId, error: String(err) });
    sync = { ok: false, error: String(err) };
  }

  // 10. The audit row — the immutable trail invoices and payment history read.
  await appendAudit({
    actorType: 'user',
    actorId: userId,
    organizationId: orgId,
    action: 'subscription.admin_granted',
    targetType: 'activation_code',
    targetId: outcome.codeId,
    before: outcome.before,
    after: {
      planCode: outcome.planCode,
      planName: outcome.planName,
      status: 'active',
      interval: 'month',
      currentPeriodStart: outcome.periodStart.toISOString(),
      currentPeriodEnd: outcome.periodEnd.toISOString(),
      via: 'activation_code',
      codeId: outcome.codeId,
      hint: outcome.hint,
      subscriptionId: outcome.subscriptionId,
      syncOk: sync.ok,
      syncError: sync.error ?? null,
    },
  });

  log.info('activation code redeemed', {
    orgId,
    userId,
    codeId: outcome.codeId,
    planCode: outcome.planCode,
  });

  const endLabel = outcome.periodEnd.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return {
    ok: true,
    planCode: outcome.planCode,
    planName: outcome.planName,
    periodStart: outcome.periodStart.toISOString(),
    periodEnd: outcome.periodEnd.toISOString(),
    syncOk: sync.ok,
    syncError: sync.error ?? null,
    message: `${outcome.planName} is active until ${endLabel}.`,
  };
}

/** The plan code of the subscription being replaced, for the audit `before`. */
async function planCodeById(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  subscriptionId: string | null,
): Promise<string | null> {
  if (!subscriptionId) return null;
  const rows = (await tx.execute(sql`
    SELECT p.code FROM subscriptions s JOIN plans p ON p.id = s.plan_id
     WHERE s.id = ${subscriptionId}::uuid LIMIT 1
  `)) as unknown as { code: string }[];
  return rows[0]?.code ?? null;
}

// ───────────────────────────────────────────────────────────────────────
//  Admin — create, list, void, redeemers
// ───────────────────────────────────────────────────────────────────────

export interface ActivationCodeRow {
  id: string;
  planCode: string;
  planName: string;
  planInterval: string;
  hint: string;
  status: 'unused' | 'redeemed' | 'void';
  createdAt: string;
  createdByUsername: string | null;
  assignedOrganizationId: string | null;
  assignedOrganizationName: string | null;
  redeemedByOrganizationId: string | null;
  redeemedByOrganizationName: string | null;
  redeemedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

/**
 * Every activation code, newest first. Never returns the hash or the
 * plaintext — only `hint` (the last four characters).
 */
export async function listActivationCodes(limit = 200): Promise<ActivationCodeRow[]> {
  const rows = (await db.execute(sql`
    SELECT c.id::text, p.code AS plan_code, p.name AS plan_name, p.interval::text AS plan_interval,
           c.hint, c.active, c.created_at,
           su.username AS created_by_username,
           c.assigned_organization_id::text, ao.name AS assigned_organization_name,
           c.used_by_organization_id::text, uo.name AS redeemed_by_organization_name,
           c.used_at, c.period_start, c.period_end
      FROM activation_codes c
      JOIN plans p ON p.id = c.plan_id
      LEFT JOIN staff_users su ON su.id = c.created_by
      LEFT JOIN organizations ao ON ao.id = c.assigned_organization_id
      LEFT JOIN organizations uo ON uo.id = c.used_by_organization_id
     ORDER BY c.created_at DESC
     LIMIT ${Math.min(500, Math.max(1, Math.floor(limit)))}
  `)) as unknown as {
    id: string;
    plan_code: string;
    plan_name: string;
    plan_interval: string;
    hint: string;
    active: boolean;
    created_at: Date | string;
    created_by_username: string | null;
    assigned_organization_id: string | null;
    assigned_organization_name: string | null;
    used_by_organization_id: string | null;
    redeemed_by_organization_name: string | null;
    used_at: Date | string | null;
    period_start: Date | string | null;
    period_end: Date | string | null;
  }[];

  return rows.map((r) => ({
    id: r.id,
    planCode: r.plan_code,
    planName: r.plan_name,
    planInterval: r.plan_interval,
    hint: r.hint,
    status: r.used_at ? 'redeemed' : r.active ? 'unused' : 'void',
    createdAt: new Date(r.created_at).toISOString(),
    createdByUsername: r.created_by_username,
    assignedOrganizationId: r.assigned_organization_id,
    assignedOrganizationName: r.assigned_organization_name,
    redeemedByOrganizationId: r.used_by_organization_id,
    redeemedByOrganizationName: r.redeemed_by_organization_name,
    redeemedAt: r.used_at ? new Date(r.used_at).toISOString() : null,
    periodStart: r.period_start ? new Date(r.period_start).toISOString() : null,
    periodEnd: r.period_end ? new Date(r.period_end).toISOString() : null,
  }));
}

/** The plans a code may be created for (Pro and Max, monthly only). */
export async function activationCodePlans(): Promise<{ id: string; code: string; name: string }[]> {
  const rows = (await db.execute(sql`
    SELECT id::text, code, name FROM plans
     WHERE code IN ('pro','max') AND interval = 'month'
     ORDER BY sort_order ASC, price_cents ASC
  `)) as unknown as { id: string; code: string; name: string }[];
  return rows;
}

/** A small org picker list for the create dialog (id + name, not deleted). */
export async function activationCodeOrgOptions(limit = 200): Promise<{ id: string; name: string }[]> {
  const rows = (await db.execute(sql`
    SELECT id::text, name FROM organizations
     WHERE status <> 'deleted'
     ORDER BY name ASC
     LIMIT ${Math.min(500, Math.max(1, Math.floor(limit)))}
  `)) as unknown as { id: string; name: string }[];
  return rows;
}

export interface CreateActivationCodeInput {
  planCode: string;
  count?: number;
  assignOrganizationId?: string | null;
}

/**
 * Create one or more single-use codes for a Pro/Max monthly plan.
 *
 * The plaintexts are returned in this response and NOWHERE else: only the
 * SHA-256 hash and the 4-character hint are stored.
 */
export async function createActivationCodes(
  staffId: string,
  input: CreateActivationCodeInput,
): Promise<CreateResult> {
  const planCode = String(input.planCode ?? '').trim().toLowerCase();
  const count = Math.floor(Number(input.count ?? 1));
  const assignOrg = input.assignOrganizationId ?? null;

  if (!isChoosablePlanCode(planCode)) {
    return { ok: false, error: 'plan_not_allowed', message: REDEEM_MESSAGE.plan_not_allowed };
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
    return {
      ok: false,
      error: 'validation',
      message: `Create between 1 and ${MAX_BATCH} codes at a time.`,
    };
  }

  const plan = await db.query.plans.findFirst({ where: eq(plans.code, planCode) });
  if (!plan) {
    return { ok: false, error: 'no_such_plan', message: `No plan "${planCode}" exists.` };
  }
  if (!isRedeemablePlan(plan)) {
    return { ok: false, error: 'plan_not_allowed', message: REDEEM_MESSAGE.plan_not_allowed };
  }

  if (assignOrg) {
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, assignOrg),
      columns: { id: true, status: true },
    });
    if (!org || org.status === 'deleted') {
      return { ok: false, error: 'assigned_org_not_found', message: REDEEM_MESSAGE.assigned_org_not_found };
    }
  }

  // Generate + insert atomically. A hash collision is astronomically
  // unlikely (SHA-256), but `ON CONFLICT DO NOTHING` with a retry loop keeps
  // it honest and cannot leave a duplicate.
  const minted: { id: string; code: string }[] = [];
  try {
    for (let i = 0; i < count; i++) {
      let inserted: { id: string; code: string } | null = null;
      for (let attempt = 0; attempt < 5 && !inserted; attempt++) {
        const code = generateCode(plan.code);
        const norm = normalizeCode(code);
        const rows = (await db.execute(sql`
          INSERT INTO activation_codes (plan_id, code_hash, hint, created_by, assigned_organization_id)
          VALUES (${plan.id}::uuid, ${hashCode(norm)}, ${hintFor(norm)}, ${staffId}::uuid,
                  ${assignOrg}::uuid)
          ON CONFLICT (code_hash) DO NOTHING
          RETURNING id::text
        `)) as unknown as { id: string }[];
        if (rows[0]) inserted = { id: rows[0].id, code: norm };
      }
      if (!inserted) {
        return { ok: false, error: 'conflict', message: 'Could not generate a unique code. Try again.' };
      }
      minted.push(inserted);
    }
  } catch (err) {
    log.error('activation code creation failed', { staffId, planCode, error: String(err) });
    return { ok: false, error: 'conflict', message: 'Could not create the code. Try again.' };
  }

  await appendAudit({
    actorType: 'user',
    actorId: staffId,
    organizationId: null,
    action: 'activation_code.created',
    targetType: 'activation_code',
    targetId: minted[0]!.id,
    after: {
      planCode: plan.code,
      planName: plan.name,
      count: minted.length,
      ids: minted.map((m) => m.id),
      hints: minted.map((m) => m.code.slice(-4)),
      assignedOrganizationId: assignOrg,
    },
  });

  return {
    ok: true,
    codes: minted,
    planCode: plan.code,
    planName: plan.name,
  };
}

/**
 * Void (deactivate) or re-activate an UNUSED code. A redeemed code cannot be
 * changed: it is history. Returns a discriminated result the route maps to
 * its envelope.
 */
export async function setActivationCodeActive(
  staffId: string,
  id: string,
  active: boolean,
): Promise<{ ok: true } | { ok: false; error: ActivationError; message: string }> {
  const existing = await db.query.activationCodes.findFirst({
    where: eq(activationCodes.id, id),
    columns: { id: true, active: true, usedAt: true },
  });
  if (!existing) {
    return { ok: false, error: 'not_found', message: REDEEM_MESSAGE.not_found };
  }
  if (existing.usedAt) {
    return { ok: false, error: 'already_used', message: REDEEM_MESSAGE.already_used };
  }
  if (existing.active === active) {
    return { ok: false, error: 'conflict', message: 'That code is already in that state.' };
  }

  await db.update(activationCodes).set({ active }).where(eq(activationCodes.id, id));

  await appendAudit({
    actorType: 'user',
    actorId: staffId,
    organizationId: null,
    action: active ? 'activation_code.reactivated' : 'activation_code.voided',
    targetType: 'activation_code',
    targetId: id,
    before: { active: existing.active },
    after: { active },
  });

  return { ok: true };
}

export interface ActivationCodeRedemptionRow {
  codeId: string;
  hint: string;
  planCode: string;
  planName: string;
  organizationId: string;
  organizationName: string;
  userEmail: string | null;
  redeemedAt: string;
  periodStart: string | null;
  periodEnd: string | null;
}

/** Who redeemed one code (0 or 1 rows — a code is single-use). */
export async function activationCodeRedemptions(codeId: string): Promise<ActivationCodeRedemptionRow[]> {
  const rows = (await db.execute(sql`
    SELECT c.id::text, c.hint, p.code AS plan_code, p.name AS plan_name,
           c.used_by_organization_id::text AS organization_id,
           o.name AS organization_name,
           u.email AS user_email,
           c.used_at, c.period_start, c.period_end
      FROM activation_codes c
      JOIN plans p ON p.id = c.plan_id
      JOIN organizations o ON o.id = c.used_by_organization_id
      LEFT JOIN users u ON u.id = c.used_by_user_id
     WHERE c.id = ${codeId}::uuid
       AND c.used_at IS NOT NULL
  `)) as unknown as {
    id: string;
    hint: string;
    plan_code: string;
    plan_name: string;
    organization_id: string;
    organization_name: string;
    user_email: string | null;
    used_at: Date | string;
    period_start: Date | string | null;
    period_end: Date | string | null;
  }[];

  return rows.map((r) => ({
    codeId: r.id,
    hint: r.hint,
    planCode: r.plan_code,
    planName: r.plan_name,
    organizationId: r.organization_id,
    organizationName: r.organization_name,
    userEmail: r.user_email,
    redeemedAt: new Date(r.used_at).toISOString(),
    periodStart: r.period_start ? new Date(r.period_start).toISOString() : null,
    periodEnd: r.period_end ? new Date(r.period_end).toISOString() : null,
  }));
}

/**
 * The customer-side "can I use a code right now?" — whether a paid month is
 * still running for this org. Drives the redeem page copy (the card says
 * "active until <date>, keep your code for the next month" instead of
 * offering a form that will 409). Reads one row — cheap.
 */
export async function livePaidMonthEnd(orgId: string): Promise<{ planName: string | null; endsAt: string } | null> {
  const rows = (await db.execute(sql`
    SELECT p.name AS plan_name, s.current_period_end
      FROM subscriptions s JOIN plans p ON p.id = s.plan_id
     WHERE s.organization_id = ${orgId}::uuid
       AND s.status = 'active'
       AND s.current_period_end IS NOT NULL
       AND s.current_period_end > now()
     ORDER BY s.updated_at DESC
     LIMIT 1
  `)) as unknown as { plan_name: string | null; current_period_end: Date | string }[];
  const r = rows[0];
  if (!r) return null;
  return { planName: r.plan_name, endsAt: new Date(r.current_period_end).toISOString() };
}
