/**
 * Grandfathering: a paying customer finishes their period on the terms they
 * bought (migration 0060).
 *
 * The failure this prevents is concrete: `plans` is shared, so changing a
 * pool moves every org at the next sync — hourly for the reconciler, immediate
 * on a payment approval. Someone who paid on 5 December for a period ending
 * 5 January must not be switched on 8 December.
 *
 * `activeGrandfather` is the whole decision, so it is tested exhaustively:
 * a pin covers a period, and anything that fails to parse must fall back to
 * the plan rather than locking a customer out.
 */
import { describe, it, expect } from 'vitest';
import { activeGrandfather } from '@/lib/entitlements/allowed-models';

const pin = (over: Record<string, unknown> = {}) => ({
  source: 'pre-0060',
  tokenLimits: { smart: 150_000_000 },
  dailyTokenCap: null,
  models: ['smart', 'frontier', 'fable'],
  maxKeys: 15,
  pinnedUntil: '2026-12-28T13:36:53.782Z',
  ...over,
});

const MID = new Date('2026-12-09T00:00:00Z');
const AFTER = new Date('2026-12-29T00:00:00Z');
const EXACT = new Date('2026-12-28T13:36:53.782Z');

describe('activeGrandfather', () => {
  it('holds the pinned terms inside the period', () => {
    const out = activeGrandfather(pin(), MID);
    expect(out).not.toBeNull();
    expect(out?.tokenLimits).toEqual({ smart: 150_000_000 });
    expect(out?.dailyTokenCap).toBeNull();
  });

  it('expires exactly at pinnedUntil — the renewal switch, with no job', () => {
    expect(activeGrandfather(pin(), AFTER)).toBeNull();
    // At the boundary itself the period is over: exclusive, like every other
    // window in this codebase.
    expect(activeGrandfather(pin(), EXACT)).toBeNull();
    expect(activeGrandfather(pin(), new Date(EXACT.getTime() - 1))).not.toBeNull();
  });

  it('keeps a null daily cap meaning "no cap", not zero', () => {
    // A pre-0060 Pro had no daily cap. Reading it as 0 would also mean "no
    // cap" in this system, but reading it as a missing key must not crash.
    const out = activeGrandfather(pin({ dailyTokenCap: null }), MID);
    expect(out?.dailyTokenCap).toBeNull();
  });

  it('honours a pinned numeric cap', () => {
    const out = activeGrandfather(pin({ dailyTokenCap: 8_000_000 }), MID);
    expect(Number(out?.dailyTokenCap)).toBe(8_000_000);
  });

  it('falls back to the plan when the snapshot is unusable', () => {
    // Null / missing: a new account, or a row the migration did not pin.
    expect(activeGrandfather(null, MID)).toBeNull();
    expect(activeGrandfather(undefined, MID)).toBeNull();
    // No deadline: cannot be honoured, because it would never end.
    expect(activeGrandfather(pin({ pinnedUntil: undefined }), MID)).toBeNull();
    expect(activeGrandfather(pin({ pinnedUntil: 'not-a-date' }), MID)).toBeNull();
    // An empty model list would cut every request.
    expect(activeGrandfather(pin({ models: [] }), MID)).toBeNull();
    // An empty token map reads as UNLIMITED in this system (0046) — refuse it.
    expect(activeGrandfather(pin({ tokenLimits: {} }), MID)).toBeNull();
    expect(activeGrandfather(pin({ tokenLimits: undefined }), MID)).toBeNull();
  });

  it('never throws on a hostile snapshot', () => {
    for (const bad of [null, undefined, {}, [], 'string', 42, { pinnedUntil: 7 }]) {
      expect(() => activeGrandfather(bad as never, MID)).not.toThrow();
    }
  });
});
