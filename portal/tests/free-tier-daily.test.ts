import { describe, it, expect } from 'vitest';

import { canChatDaily, secondsUntilTunisMidnight, tunisDayExpr } from '@/lib/chat/daily-quota';
import { CHAT_DAILY_FREE } from '@/lib/pricing/facts';

/**
 * The free tier's daily gate, in pure arithmetic.
 *
 * The reserve/refund pair needs a database, but the DECISION and the day
 * boundary are pure and are exactly where a silent off-by-one lives: a
 * `<=` instead of `<` gives 31 messages, and a UTC day resets at 01:00
 * Tunis instead of midnight. Both are pinned here.
 */
describe('canChatDaily', () => {
  it('allows every message below the cap', () => {
    expect(canChatDaily(0, 30).allowed).toBe(true);
    expect(canChatDaily(29, 30).allowed).toBe(true);
    expect(canChatDaily(29, 30).remaining).toBe(1);
  });

  it('refuses the message AT the cap, not past it', () => {
    // The 30th is sent when used=29 (allowed, becomes 30). The 31st is
    // refused: used=30, limit=30.
    expect(canChatDaily(30, 30).allowed).toBe(false);
    expect(canChatDaily(30, 30).remaining).toBe(0);
    expect(canChatDaily(31, 30).allowed).toBe(false);
    expect(canChatDaily(31, 30).remaining).toBe(0); // clamped, never negative
  });

  it('a non-positive limit means no cap (paid/trial rows)', () => {
    expect(canChatDaily(999, 0).allowed).toBe(true);
    expect(canChatDaily(999, -1).allowed).toBe(true);
    expect(canChatDaily(0, 0).remaining).toBe(Infinity);
  });

  it('treats a NaN or negative used count as zero rather than blocking', () => {
    expect(canChatDaily(NaN, 30).allowed).toBe(true);
    expect(canChatDaily(-5, 30).used).toBe(0);
  });
});

describe('Tunis day boundary', () => {
  it('is a date, one hour ahead of UTC', () => {
    const expr = tunisDayExpr();
    expect(expr).toContain('interval');
    expect(expr).toContain('::date');
  });

  it('secondsUntilTunisMidnight is positive and under a day', () => {
    // A few instants across the day, including just before and after Tunis
    // midnight (UTC 23:00).
    for (const iso of [
      '2026-12-11T00:00:00Z', // 01:00 Tunis
      '2026-12-11T22:59:00Z', // 23:59 Tunis
      '2026-12-11T23:00:00Z', // 00:00 Tunis next day
      '2026-12-11T12:00:00Z', // 13:00 Tunis
    ]) {
      const s = secondsUntilTunisMidnight(new Date(iso));
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(24 * 60 * 60);
    }
  });

  it('rolls at Tunis midnight, not UTC midnight', () => {
    // 22:59 UTC is 23:59 Tunis — one minute to the Tunis midnight, even
    // though UTC midnight is over an hour away.
    const s = secondsUntilTunisMidnight(new Date('2026-12-11T22:59:00Z'));
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThanOrEqual(120);
  });
});

describe('the published number', () => {
  it('is 30', () => {
    expect(CHAT_DAILY_FREE).toBe(30);
  });
});
