/**
 * The sign-up trial — the promise the marketing pages make.
 *
 * Every surface says "a 3-day trial, no card". Before `startSignupTrial` this
 * was false: sign-up created an org with no subscription, the only route to
 * the trial was a promo code on no public page, and a visitor's first screen
 * was "Choose a plan".
 *
 * These read the source rather than the database because the properties that
 * matter are structural — an unattended test cannot create an org — and each
 * one corresponds to a way the promise can silently break again.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import { TRIAL_DAYS, TRIAL_LABEL } from '@/lib/pricing/facts';

const autoTrial = readFileSync('lib/trial/auto-start.ts', 'utf8');
const provision = readFileSync('lib/auth/provision.ts', 'utf8');

describe('the sign-up trial', () => {
  it('is started when a new account is provisioned', () => {
    // On the `created` path only. Provisioning runs on every authenticated
    // request, so an unguarded call would try to start a trial repeatedly.
    expect(provision).toContain('await startSignupTrial(created.id)');
    // It must sit on the creation return, not before the early "existing
    // member" return — a returning customer must never re-enter a trial.
    // Match the CALL, not the import: `indexOf` on the bare name found the
    // import at the top of the file and proved nothing.
    const call = provision.search(/await startSignupTrial\(/);
    const earlyReturn = provision.search(/return \{ organizationId: existing\.organizationId/);
    expect(call).toBeGreaterThan(-1);
    expect(earlyReturn).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(earlyReturn);
  });

  it('never overwrites a subscription that already exists', () => {
    expect(autoTrial).toContain('if (existing)');
    // The insert is guarded so a race produces one row, not two.
    expect(autoTrial).toContain('onConflictDoNothing');
  });

  it('takes its length from the catalog, not from a campaign code', () => {
    // A promo code carries its own window; a trial started by signing up is
    // not a campaign, so a campaign expiring must not shorten it.
    expect(autoTrial).toContain('trialPlan.trialDays');
    expect(autoTrial).not.toContain('trialCodes');
  });

  it('cannot break sign-up when it fails', () => {
    // Every failure path returns { started: false } and the account still
    // works at the paywall. A throw here would be a sign-up outage.
    expect(autoTrial).toContain('catch (e)');
    expect(autoTrial).toMatch(/started: false, reason: 'error'/);
    expect(autoTrial).not.toMatch(/throw /);
  });

  it('pushes the limits to the gateway so the trial is usable at once', () => {
    expect(autoTrial).toContain('syncOrganizationEntitlements');
  });
});

describe('the trial length the pages quote', () => {
  it('is one constant, and it is the 3 days the catalog grants', () => {
    expect(TRIAL_DAYS).toBe(3);
    expect(TRIAL_LABEL).toBe('3-day trial, no card');
  });

  it('is what the comparison table prints, for both paid plans', () => {
    // These said "7 days, no card" while plans.trial_days was 3 — a false
    // offer on the pricing page, which is the one page a buyer checks.
    const src = readFileSync('lib/pricing/facts.ts', 'utf8');
    expect(src).not.toMatch(/7 days, no card/);
    expect(src).toContain('pro: TRIAL_LABEL');
    expect(src).toContain('max: TRIAL_LABEL');
  });

  it('matches the migration that sets the trial row', () => {
    const sql = readFileSync('db/migrations/0061_prompt_plan_ladder.sql', 'utf8');
    expect(sql).toMatch(/trial_days\s*=\s*3/);
  });
});
