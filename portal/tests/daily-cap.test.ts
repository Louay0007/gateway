import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The retired caps — daily token cap (0043) and the monthly token pool.
 *
 * These used to assert that the cap CUT. They now assert the opposite, and
 * the reason is a product decision, not a preference: the plan is sold in
 * prompts (0061), so prompts are the unit that may stop a customer. Gating
 * on tokens sold a second, invisible quota in a unit nobody bought, and the
 * daily cap cut a paying customer off mid-period for a number they were
 * never shown.
 *
 * Reading the source rather than executing it is deliberate: the rule is
 * "no branch in this file can withdraw an alias for token volume", which is
 * a property of the code, and it has to hold for every plan including ones
 * the test does not construct.
 */
describe('token caps do not gate', () => {
  const src = readFileSync('lib/entitlements/allowed-models.ts', 'utf8');

  it('allows every entitled alias when the prompt allowance is not spent', () => {
    // The only withdrawal is `promptsExhausted`. Nothing reduces `entitled`
    // by token volume any more.
    expect(src).toContain('allowed: promptsExhausted ? [] : entitled');
  });

  it('has no daily-cap branch left', () => {
    // The former `allowed: dailyExhausted ? [] : allowed` line. Its absence
    // is the whole change; a reintroduction is a regression.
    expect(src).not.toContain('dailyExhausted');
    expect(src).not.toMatch(/if \(dailyCap > 0\)/);
  });

  it('does not call the token-pool gate', () => {
    // `computeTokenAllowedModels` returns [] once the pool is spent. It must
    // not be wired into the allowlist again without revisiting this test.
    expect(src).not.toContain('computeTokenAllowedModels(');
  });

  it('keeps the two ACCOUNT-level cuts, which are not quotas', () => {
    // `allowed: []` appears exactly twice: no subscription row, and a `cut`
    // effect (suspended or expired). Both are account state, not allowance.
    // A third occurrence would mean a quota has crept back in.
    expect((src.match(/allowed: \[\]/g) ?? []).length).toBe(2);
    expect(src).toContain("effect: 'cut'");
  });

  it('still REPORTS token spend for the dashboard and cost lines', () => {
    // Removing enforcement must not remove the measurement: the usage chart
    // and the reconciliation read these.
    expect(src).toContain('BILLABLE_TOKEN_COLUMNS');
    expect(src).toContain('usedTokensBy');
  });

  it('counts prompts the way the plan sells them', () => {
    // DISTINCT on prompt_id (0059) plus the pre-0059 rows that carried only
    // prompt_count: a retry or a tool round trip is one prompt, which is the
    // product claim the pricing page makes.
    expect(src).toContain('COUNT(DISTINCT u.prompt_id)');
    expect(src).toContain('u.prompt_count');
  });

  it('does not wall a pinned subscription by an allowance it never bought', () => {
    // 0060: a pre-0061 subscription keeps the terms it paid for. Reading the
    // new plan's prompt allowance here would switch it mid-period.
    expect(src).toContain('pinned\n    ? null');
  });
});
