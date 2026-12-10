/**
 * The public assistant's spend gate — the arithmetic that bounds an
 * unauthenticated inference path.
 *
 * WHY THIS IS TESTED AT ALL. `/api/assistant` is the only route in the product
 * that spends tokens without a customer's key behind them. A bug in this gate is
 * not a UI bug; it is an unbounded bill. The SQL is exercised by the deploy's
 * own health, but the DECISION — allowed, and which ceiling stopped it — is pure
 * and belongs here, the same split `lib/chat/quota.ts` uses.
 */
import { describe, expect, it } from 'vitest';

import {
  ASSISTANT_DAILY_MAX,
  ASSISTANT_DAILY_MAX_USD,
  canSpend,
  capMessage,
} from '@/lib/assistant/limit';
import { ASSISTANT_CONTACT } from '@/lib/assistant/knowledge';

describe('canSpend', () => {
  it('allows a fresh day', () => {
    const d = canSpend({ prompts: 0, usd: 0 });
    expect(d.allowed).toBe(true);
    if (d.allowed) expect(d.remaining).toBe(ASSISTANT_DAILY_MAX);
  });

  it('allows the last turn before the ceiling', () => {
    const d = canSpend({ prompts: ASSISTANT_DAILY_MAX - 1, usd: 0 });
    expect(d.allowed).toBe(true);
    if (d.allowed) expect(d.remaining).toBe(1);
  });

  it('refuses exactly at the turn ceiling', () => {
    const d = canSpend({ prompts: ASSISTANT_DAILY_MAX, usd: 0 });
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe('turns');
  });

  it('refuses past the turn ceiling', () => {
    const d = canSpend({ prompts: ASSISTANT_DAILY_MAX + 50, usd: 0 });
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe('turns');
  });

  it('refuses on cost even with turns left — the second ceiling is real', () => {
    const d = canSpend({ prompts: 1, usd: ASSISTANT_DAILY_MAX_USD });
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe('cost');
  });

  it('never reports a negative remainder', () => {
    for (const prompts of [0, 1, ASSISTANT_DAILY_MAX - 1]) {
      const d = canSpend({ prompts, usd: 0 });
      if (d.allowed) expect(d.remaining).toBeGreaterThanOrEqual(0);
    }
  });

  it('treats float noise just under the cost ceiling as spent', () => {
    // 0.1 + 0.2 style drift must not hand out one more turn.
    const d = canSpend({ prompts: 0, usd: ASSISTANT_DAILY_MAX_USD - 1e-12 });
    expect(d.allowed).toBe(false);
  });
});

describe('capMessage', () => {
  it('names the WhatsApp route rather than a limit or a time', () => {
    const msg = capMessage(ASSISTANT_CONTACT);
    expect(msg).toContain('WhatsApp');
    // A capped visitor is mid-conversation: the sentence must carry the way out,
    // and must not quote an internal threshold back at them.
    expect(msg).not.toMatch(String(ASSISTANT_DAILY_MAX));
    expect(msg).not.toMatch(/quota|token limit|budget/i);
  });
});
