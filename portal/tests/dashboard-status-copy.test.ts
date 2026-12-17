/**
 * The sentence at the top of the Overview, for every tone.
 *
 * The dashboard's job is to answer "am I about to run out?" in one line.
 * This asserts the line, the tone and the action for each state, plus the
 * two places pluralisation and missing dates go wrong.
 *
 * THE QUOTA IS PROMPTS (0061). Every fixture below drives the tone through
 * `promptLimit`/`promptsUsed`; token figures are passed in one case to prove
 * they cannot change the answer. A customer at 100% token spend is still
 * served, so a strip that says "out of tokens" there is a bug, not copy.
 */
import { describe, it, expect } from "vitest";

import { statusCopy, type StatusCopyInput } from "@/lib/dashboard/status-copy";

const LIMIT = 50_000;
const RESETS = "15 December";

const base = (over: Partial<StatusCopyInput> = {}): StatusCopyInput => ({
  promptLimit: LIMIT,
  promptsUsed: 0,
  resets: RESETS,
  daysLeft: null,
  ...over,
});

describe("statusCopy — prompts are the quota", () => {
  it("healthy: names what is left and when it resets", () => {
    const c = statusCopy(base());
    expect(c.tone).toBe("healthy");
    expect(c.headline).toBe("50,000 of 50,000 prompts left");
    expect(c.detail).toBe("resets 15 December");
    expect(c.cta).toBeNull();
  });

  it("watching: leads with the percentage and the days at this rate", () => {
    const c = statusCopy(base({ promptsUsed: LIMIT * 0.87, daysLeft: 4 }));
    expect(c.tone).toBe("watching");
    expect(c.headline).toBe("87% used — 6,500 prompts left");
    expect(c.detail).toBe("about 4 days left at this rate");
    expect(c.cta?.label).toBe("Add prompts");
  });

  it("watching: singular day, and falls back to the reset date", () => {
    const c = statusCopy(base({ promptsUsed: LIMIT * 0.9, daysLeft: 1 }));
    expect(c.detail).toBe("about 1 day left at this rate");

    const noRate = statusCopy(base({ promptsUsed: LIMIT * 0.9, daysLeft: null }));
    expect(noRate.detail).toBe("resets 15 December");
  });

  it("warning: upgrades rather than adding prompts", () => {
    const c = statusCopy(base({ promptsUsed: LIMIT * 0.96, daysLeft: 0 }));
    expect(c.tone).toBe("warning");
    expect(c.cta?.label).toBe("Upgrade");
  });

  it("blocked: says paused until renewal, never 'tomorrow'", () => {
    const c = statusCopy(base({ promptsUsed: LIMIT, daysLeft: 0 }));
    expect(c.tone).toBe("blocked");
    expect(c.headline).toBe("Out of prompts for this period");
    expect(c.detail).toBe("Every model is paused until renewal on 15 December.");
    expect(c.detail).not.toMatch(/tomorrow|midnight/i);
    expect(c.cta?.label).toBe("Upgrade");
  });

  it("blocked: still reads correctly with no period end", () => {
    const c = statusCopy(base({ promptsUsed: LIMIT + 1, resets: null }));
    expect(c.detail).toBe("Every model is paused until renewal.");
  });

  it("unlimited prompt plan: says there is no wall instead of a fake limit", () => {
    const c = statusCopy(base({ promptLimit: null, promptsUsed: 12_345 }));
    expect(c.tone).toBe("unlimited");
    expect(c.headline).toBe("No prompt limit on this plan");
    expect(c.cta).toBeNull();

    const zero = statusCopy(base({ promptLimit: 0, promptsUsed: 1, resets: null }));
    expect(zero.tone).toBe("unlimited");
    expect(zero.detail).toBeNull();
  });

  it("no plan: points at the next step", () => {
    const c = statusCopy(base({ promptLimit: 0, noPlan: true, resets: null }));
    expect(c.headline).toBe("No active plan");
    expect(c.detail).toContain("Pick a plan");
    expect(c.cta?.label).toBe("Upgrade");
  });

  it("token spend cannot decide the tone", () => {
    // Fully spent token pool, but prompts untouched: the gateway still
    // serves. The old token-based strip said "Out of tokens" here.
    const spentTokens = statusCopy(
      base({ promptsUsed: 0, poolTokens: 50_000_000, poolUsedTokens: 50_000_000 }),
    );
    expect(spentTokens.tone).toBe("healthy");

    // No token spend, prompts exhausted: the gateway blocks. The old strip
    // said "50M of 50M left" here.
    const exhaustedPrompts = statusCopy(
      base({ promptsUsed: LIMIT, poolTokens: 50_000_000, poolUsedTokens: 0 }),
    );
    expect(exhaustedPrompts.tone).toBe("blocked");
    expect(exhaustedPrompts.headline).toBe("Out of prompts for this period");
  });
});
