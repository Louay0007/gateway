/**
 * Activation codes — the pure rules and the source invariants.
 *
 * The database half (atomic single-use UPDATE, the subscription row, the
 * audit row, the invoice) is proven against a real Postgres by
 * `scripts/verify-activation-codes.ts`; mocking `db` here would prove only
 * that the mock was called. What IS asserted here is everything whose wrong
 * answer is silent: code shape, normalisation, hashing, the redemption
 * state table, and the role/re-check lines the routes must carry.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CHOOSABLE_PLAN_CODES,
  CODE_ALPHABET,
  CODE_LENGTH,
  codePrefixFor,
  decideRedemption,
  generateCode,
  hashCode,
  hintFor,
  isChoosablePlanCode,
  isRedeemablePlan,
  looksLikeCode,
  normalizeCode,
  periodFromRedemption,
} from '@/lib/activation-codes/policy';

const PORTAL = new URL('../', import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(PORTAL, rel), 'utf8');

describe('code format', () => {
  it('is ZN-<PLAN>-XXXX-XXXX with 8 unambiguous characters', () => {
    const code = generateCode('pro');
    expect(code).toMatch(/^ZN-PRO-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(code.length).toBe(CODE_LENGTH);
    expect(code.startsWith(codePrefixFor('pro'))).toBe(true);
    expect(generateCode('max')).toMatch(/^ZN-MAX-/);
  });

  it('never contains the look-alike characters O, 0, I, 1', () => {
    for (const ch of 'O0I1') expect(CODE_ALPHABET).not.toContain(ch);
    expect(CODE_ALPHABET).toHaveLength(32);
    for (let i = 0; i < 200; i++) {
      const body = generateCode('pro').slice('ZN-PRO-'.length);
      expect(body).not.toMatch(/[O0I1]/);
    }
  });

  it('normalises case and whitespace so a code typed from chat still works', () => {
    expect(normalizeCode('  zn-pro-7k2m-9qxd ')).toBe('ZN-PRO-7K2M-9QXD');
  });

  it('hashes deterministically and the hint is only the last four characters', () => {
    const c = normalizeCode('ZN-PRO-7K2M-9QXD');
    expect(hashCode(c)).toBe(hashCode(c));
    expect(hashCode(c)).toHaveLength(64);
    expect(hashCode(c)).not.toBe(hashCode('ZN-PRO-7K2M-9QXE'));
    expect(hintFor(c)).toBe('9QXD');
  });

  it('recognises the shape before any lookup', () => {
    expect(looksLikeCode('ZN-PRO-7K2M-9QXD')).toBe(true);
    expect(looksLikeCode('zn-max-abcd-efgh')).toBe(true);
    expect(looksLikeCode('ZN-PRO-7K2M-9QX')).toBe(false);
    expect(looksLikeCode('hello world')).toBe(false);
    expect(looksLikeCode('ZN-PRO-7K2M-9Q-0')).toBe(false); // 0 is not in the alphabet
  });

  it('two generated codes never collide in practice', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) seen.add(generateCode('pro'));
    expect(seen.size).toBe(1000);
  });
});

describe('plan eligibility', () => {
  it('only Pro and Max, and only monthly', () => {
    expect(CHOOSABLE_PLAN_CODES).toEqual(['pro', 'max', 'unlimited']);
    expect(isRedeemablePlan({ code: 'pro', interval: 'month' })).toBe(true);
    expect(isRedeemablePlan({ code: 'max', interval: 'month' })).toBe(true);
    expect(isRedeemablePlan({ code: 'pro', interval: 'year' })).toBe(false);
    expect(isRedeemablePlan({ code: 'enterprise', interval: 'month' })).toBe(false);
    expect(isRedeemablePlan({ code: 'trial', interval: 'month' })).toBe(false);
    expect(isRedeemablePlan({ code: 'free', interval: 'month' })).toBe(false);
    expect(isRedeemablePlan(null)).toBe(false);
    expect(isChoosablePlanCode('pro')).toBe(true);
    expect(isChoosablePlanCode('enterprise')).toBe(false);
  });
});

describe('decideRedemption — the state table', () => {
  const now = new Date('2026-12-22T10:00:00.000Z');
  const future = '2027-01-05T10:00:00.000Z';
  const past = '2026-12-20T10:00:00.000Z';
  const base = {
    code: { active: true, usedAt: null as Date | string | null, assignedOrganizationId: null as string | null },
    orgId: 'org-1',
    plan: { code: 'pro', interval: 'month' },
    subscription: null as { status: string; currentPeriodEnd: Date | string | null } | null,
    now,
  };

  it('accepts a fresh code for an org with no subscription', () => {
    expect(decideRedemption(base)).toBe('ok');
  });

  it('accepts when the previous month has ended (any status except a running active one)', () => {
    for (const status of ['canceled', 'unpaid', 'past_due', 'paused', 'trialing', 'incomplete']) {
      expect(
        decideRedemption({ ...base, subscription: { status, currentPeriodEnd: past } }),
        status,
      ).toBe('ok');
    }
    // active but the end date has passed (between two job ticks): the month is over.
    expect(
      decideRedemption({ ...base, subscription: { status: 'active', currentPeriodEnd: past } }),
    ).toBe('ok');
  });

  it('refuses while a paid month is still running — the purchased month must not be swallowed', () => {
    expect(
      decideRedemption({ ...base, subscription: { status: 'active', currentPeriodEnd: future } }),
    ).toBe('active_plan');
  });

  it('refuses a used code', () => {
    expect(decideRedemption({ ...base, code: { ...base.code, usedAt: now } })).toBe('code_used');
  });

  it('refuses a voided code', () => {
    expect(decideRedemption({ ...base, code: { ...base.code, active: false } })).toBe('code_void');
  });

  it('refuses a code pre-assigned to another account, accepts the assigned one', () => {
    expect(
      decideRedemption({ ...base, code: { ...base.code, assignedOrganizationId: 'org-2' } }),
    ).toBe('assigned_other');
    expect(
      decideRedemption({ ...base, code: { ...base.code, assignedOrganizationId: 'org-1' } }),
    ).toBe('ok');
  });

  it('refuses a plan that is not Pro/Max monthly', () => {
    expect(decideRedemption({ ...base, plan: { code: 'enterprise', interval: 'month' } })).toBe(
      'plan_not_eligible',
    );
    expect(decideRedemption({ ...base, plan: { code: 'pro', interval: 'year' } })).toBe(
      'plan_not_eligible',
    );
  });
});

describe('the month a code opens', () => {
  it('starts now and ends one month later, clamped to the month end', () => {
    const now = new Date('2026-01-31T09:00:00.000Z');
    const { start, end } = periodFromRedemption(now);
    expect(start.toISOString()).toBe(now.toISOString());
    expect(end.toISOString()).toBe('2026-02-28T09:00:00.000Z');
  });

  it('clamps a leap year to 29 February', () => {
    const { end } = periodFromRedemption(new Date('2028-01-31T09:00:00.000Z'));
    expect(end.toISOString()).toBe('2028-02-29T09:00:00.000Z');
  });
});

describe('the routes carry the guards the matrix will check', () => {
  it('customer redeem route: signed in, active org, owner only, verified email, throttled', () => {
    const src = read('app/api/activation-codes/redeem/route.ts');
    expect(src).toContain('currentUser()');
    expect(src).toContain('requireActiveOrg()');
    expect(src).toContain("roleAtLeast(ctx.role, 'owner')");
    expect(src).toContain('requireVerifiedEmail(ctx.userId)');
    expect(src).toContain('rateLimit(`activation-code:user:${ctx.userId}`');
    expect(src).toContain('clearLimit(`activation-code:user:${ctx.userId}`');
  });

  it('admin routes: GET support, POST owner, PATCH owner, redemptions support', () => {
    const list = read('app/api/admin/activation-codes/route.ts');
    expect(list).toContain("requireStaff('support')");
    expect(list).toContain("requireStaff('owner')");
    const patch = read('app/api/admin/activation-codes/[id]/route.ts');
    expect(patch).toContain("requireStaff('owner')");
    expect(patch).not.toMatch(/export async function DELETE/);
    expect(patch).not.toMatch(/DELETE\s+FROM/i);
    const redemptions = read('app/api/admin/activation-codes/[id]/redemptions/route.ts');
    expect(redemptions).toContain("requireStaff('support')");
  });

  it('service: syncs entitlements, writes the shared activation audit action, locks the rows', () => {
    const src = read('lib/activation-codes/service.ts');
    expect(src).toContain('syncOrganizationEntitlements');
    expect(src).toContain("action: 'subscription.admin_granted'");
    expect(src).toContain("via: 'activation_code'");
    expect(src).toContain('FOR UPDATE');
    expect(src).toContain('AND used_at IS NULL');
    // Never a delete of a code row: void = active=false.
    expect(src).not.toMatch(/\.delete\(\s*activationCodes\s*\)/);
    expect(src).not.toMatch(/DELETE\s+FROM\s+activation_codes/i);
    // The plaintext is never selected back.
    expect(src).not.toContain('code_hash AS');
  });

  it('payments history reports the activation_code rail without inventing an amount', () => {
    expect(read('lib/admin/payments.ts')).toContain("a.after->>'via'");
  });

  it('migration 0073 exists and creates the single-use columns', () => {
    const sql = read('db/migrations/0073_activation_codes.sql');
    for (const col of ['code_hash', 'hint', 'used_at', 'used_by_organization_id', 'period_start', 'period_end']) {
      expect(sql, col).toContain(col);
    }
    expect(sql).toContain('code_hash                TEXT NOT NULL UNIQUE');
  });
});
