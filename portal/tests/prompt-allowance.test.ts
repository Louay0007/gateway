import { describe, it, expect } from 'vitest';

import { promptAllowanceOf } from '@/lib/entitlements/prompt-allowance';

describe('the reported prompt allowance', () => {
  it('reports used, limit and remaining', () => {
    expect(promptAllowanceOf(500, 123, true)).toEqual({
      used: 123,
      limit: 500,
      remaining: 377,
      enforced: true,
    });
  });

  it('floors remaining at zero when the ledger is already past the limit', () => {
    // Between the request that overspent and the next enforcement pass the
    // count can exceed the allowance; a negative "remaining" would render as
    // a broken meter.
    expect(promptAllowanceOf(500, 512, true)).toMatchObject({ remaining: 0 });
    expect(promptAllowanceOf(500, 500, true)).toMatchObject({ remaining: 0 });
  });

  it('keeps the number visible on pinned terms, marked not enforced', () => {
    // The case that motivated this: a pre-0061 subscription has no wall, but
    // the API should still answer "40 of 500".
    expect(promptAllowanceOf(500, 40, false)).toEqual({
      used: 40,
      limit: 500,
      remaining: 460,
      enforced: false,
    });
  });

  it('is null when the plan publishes no allowance', () => {
    for (const limit of [null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(promptAllowanceOf(limit as number | null, 10, true)).toBeNull();
    }
  });

  it('treats a missing or nonsensical used count as zero', () => {
    for (const used of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(promptAllowanceOf(500, used, true)?.used).toBe(0);
    }
  });

  it('rounds a fractional count down, never up', () => {
    expect(promptAllowanceOf(500, 12.9, true)?.used).toBe(12);
  });
});
