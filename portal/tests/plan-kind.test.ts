import { describe, it, expect } from 'vitest';

import { planKindFor } from '@/lib/entitlements/plan-kind';

/**
 * planKindFor decides which wall applies. Its ORDER is the correctness: an
 * expired trial is `trial` + `canceled` and must land on FREE, not back on a
 * spent metered trial — so the cancellation checks sit ahead of the trial
 * check, and this suite pins that.
 */
describe('planKindFor', () => {
  it('a brand-new account with no subscription is FREE, not cut', () => {
    expect(planKindFor(null, null)).toBe('free');
    expect(planKindFor(undefined, undefined)).toBe('free');
  });

  it('an active paid plan is PAID', () => {
    expect(planKindFor('pro', 'active')).toBe('paid');
    expect(planKindFor('max', 'trialing')).toBe('paid');
  });

  it('past_due stays PAID — a retrying renewal must not downgrade', () => {
    expect(planKindFor('pro', 'past_due')).toBe('paid');
  });

  it('canceled and unpaid fall to FREE', () => {
    expect(planKindFor('max', 'canceled')).toBe('free');
    expect(planKindFor('pro', 'unpaid')).toBe('free');
  });

  it('an EXPIRED TRIAL graduates to FREE, not back onto the trial', () => {
    // trial-expiry flips status to 'canceled' while plan_code stays 'trial'.
    // The cancellation check must win, or the user lands on a metered trial
    // whose 50 prompts were spent days ago.
    expect(planKindFor('trial', 'canceled')).toBe('free');
  });

  it('a row still on the retired trial plan is free', () => {
    expect(planKindFor('trial', 'trialing')).toBe('free');
    expect(planKindFor('trial', 'active')).toBe('free');
  });

  it('paused is CUT — a hold, not a downgrade', () => {
    expect(planKindFor('pro', 'paused')).toBe('cut');
    expect(planKindFor('max', 'paused')).toBe('cut');
  });

  it('incomplete (abandoned checkout) falls to FREE', () => {
    expect(planKindFor('pro', 'incomplete')).toBe('free');
  });

  it('an unknown status on a real plan defaults to PAID', () => {
    expect(planKindFor('enterprise', 'weird_new_status')).toBe('paid');
  });
});
