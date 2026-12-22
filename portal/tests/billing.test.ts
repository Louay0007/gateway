/**
 * Billing unit tests — the pure surface that must stay right now that payment
 * runs over WhatsApp and staff grants activate plans.
 */
import { describe, expect, it } from 'vitest';
import {
  BillingError,
  planStateFromStatus,
  summarizePlan,
} from '@/lib/billing/state';

describe('plan state vocabulary', () => {
  it('maps payment-incomplete to pending, everything else 1:1', () => {
    expect(planStateFromStatus('incomplete')).toBe('pending');
    expect(planStateFromStatus('active')).toBe('active');
    expect(planStateFromStatus('past_due')).toBe('past_due');
    expect(planStateFromStatus('canceled')).toBe('canceled');
    expect(planStateFromStatus('unpaid')).toBe('unpaid');
    expect(planStateFromStatus('paused')).toBe('paused');
  });

  it('treats a defensive trialing status as full access', () => {
    expect(planStateFromStatus('trialing')).toBe('active');
  });
});

describe('BillingError', () => {
  it('carries the http status the api layer answers with', () => {
    expect(new BillingError('validation', 'no').status).toBe(400);
    expect(new BillingError('conflict', 'no').status).toBe(409);
    expect(new BillingError('not_found', 'no').status).toBe(404);
    // A suspended account is refused the money path (0009 admin console).
    expect(new BillingError('forbidden', 'suspended').status).toBe(403);
    expect(new BillingError('upstream', 'no').status).toBe(502);
    expect(new BillingError('internal', 'no').status).toBe(500);
    // The paywall is a real status code, not a 500 pretending.
    expect(new BillingError('payment_required', 'choose a plan').status).toBe(402);
  });
});

describe('summarizePlan — trial terms (0009)', () => {
  const base = {
    code: 'starter',
    name: 'Starter',
    description: null,
    priceCents: 2000,
    interval: 'month',
    includedSpendCents: 2000,
    hardCapCents: 4000,
    rpmLimit: 60,
    tpmLimit: 100000,
    maxConcurrentRequests: 5,
    maxKeys: 2,
    rateMultiplierBps: 13000,
    models: ['gpt-4o-mini'],
  };

  it('defaults missing token limits to empty (unlimited), not Infinity', () => {
    expect(summarizePlan(base).tokenLimits).toEqual({});
  });

  it('keeps numeric token limits and drops non-numeric ones', () => {
    const summary = summarizePlan({
      ...base,
      tokenLimits: { fast: 100_000_000, smart: 100_000_000, bogus: 'x' },
    });
    expect(summary.tokenLimits).toEqual({ fast: 100_000_000, smart: 100_000_000 });
  });

  it('treats a malformed jsonb value as empty limits', () => {
    expect(
      summarizePlan({ ...base, tokenLimits: ['not', 'an', 'object'] }).tokenLimits,
    ).toEqual({});
  });
});
