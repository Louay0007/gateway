import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Token caps do not gate, and (since 0066) prompt exhaustion closes the API
 * but NOT the chat.
 *
 * These used to assert that a daily token cap CUT, then that it did not. They
 * now assert the shape 0066 introduced: the single wall reports a KIND and
 * two model lists, and the only thing that can stop a PAID customer's chat is
 * an account-level cut (paused/suspended) — never a spent prompt allowance.
 * A spent allowance empties `apiModels` only, so chat keeps working.
 *
 * Reading the source rather than executing it is deliberate: the rule is a
 * property of the code that has to hold for every plan, including ones the
 * test does not construct.
 */
describe('token caps do not gate', () => {
  const src = readFileSync('lib/entitlements/allowed-models.ts', 'utf8');

  it('never reduces the chat list by token volume', () => {
    // `chatModels` is the entitled list unless the TRIAL (metered) or a cut.
    // There is no token branch anywhere that shortens it.
    expect(src).toContain("const chatModels = meteredTogether && promptsExhausted ? [] : entitled;");
    // The retired per-alias token gate must not be wired back in.
    expect(src).not.toContain('computeTokenAllowedModels(');
  });

  it('closes the API list — not the chat — when prompts run out', () => {
    // The whole point of 0066: a spent prompt allowance empties `apiModels`,
    // and `apiModels` is what the API wall reads.
    expect(src).toContain('const apiModels = promptsExhausted ? [] : entitled;');
  });

  it('bounds the trial together, so a spent trial stops chat too', () => {
    // The trial is the ONE kind where chat and API share the meter; its 50
    // prompts are an evaluation, not a free month of Pro.
    expect(src).toContain("const meteredTogether = kind === 'trial';");
  });

  it('has no daily token-cap branch left', () => {
    expect(src).not.toContain('dailyExhausted');
    expect(src).not.toMatch(/if \(dailyCap > 0\)/);
  });

  it('has no per-alias token-pool gate', () => {
    expect(src).not.toContain('computeTokenAllowedModels(');
  });

  it('still REPORTS token spend for the dashboard and cost lines', () => {
    // Removing enforcement must not remove the measurement.
    expect(src).toContain('BILLABLE_TOKEN_COLUMNS');
    expect(src).toContain('usedTokensBy');
  });

  it('counts prompts the way the plan sells them — API routes only', () => {
    // DISTINCT on prompt_id (0059) plus pre-0059 rows that carried only
    // prompt_count. And since 0066 the count is filtered to API routes, so a
    // paid customer's unlimited chat never appears against the allowance.
    expect(src).toContain('COUNT(DISTINCT u.prompt_id)');
    expect(src).toContain('u.prompt_count');
    expect(src).toContain("u.route IN ('messages','responses')");
    expect(src).toContain("kind = 'chat'");
  });

  it('does not wall a pinned subscription by an allowance it never bought', () => {
    // 0060: a pre-0061 subscription keeps the terms it paid for. The WALL
    // stays null for it…
    expect(src).toContain('const promptLimit = pinned ? null : catalogPromptLimit;');
    // …while the REPORTED meter is still filled from the catalogue and marked
    // as not enforced, so the API can answer "used / limit / remaining".
    expect(src).toContain(
      'promptAllowance: promptAllowanceOf(catalogPromptLimit, promptsUsed, promptLimit !== null)',
    );
  });

  it('resolves a KIND for every account, so the wall can branch correctly', () => {
    expect(src).toContain('planKindFor(');
    expect(src).toContain("kind === 'free'");
  });
});
