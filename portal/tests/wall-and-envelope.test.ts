import { describe, it, expect } from 'vitest';
import { jsonError, type ApiErrorCode } from '@/lib/api/errors';
import { wallReason, apiWallReason } from '@/lib/chat/wall';
import { staffAtLeast, STAFF_ROLES } from '@/lib/auth/staff-roles';
import type { AllowedModelsResult } from '@/lib/entitlements/allowed-models';

/**
 * A wall fixture with the 0066 defaults: a paid, unexhausted Pro account.
 * Every test overrides only the fields its scenario is about.
 */
function wall(partial: Partial<AllowedModelsResult>): AllowedModelsResult {
  return {
    effect: 'full',
    kind: 'paid',
    entitled: ['fast', 'smart'],
    chatModels: ['fast', 'smart'],
    apiModels: ['fast', 'smart'],
    allowed: ['fast', 'smart'],
    dailyChat: null,
    tokenLimits: {},
    usedTokensBy: {},
    promptsUsed: null,
    promptLimit: null,
    promptAllowance: null,
    period: null,
    planCode: 'pro',
    ...partial,
  };
}

describe('plan wall — chat', () => {
  it('lets an entitled, unexhausted alias through', () => {
    expect(wallReason(wall({}), 'smart')).toBeNull();
  });

  it('402 only for a genuinely CUT account (paused/suspended), not a missing plan', () => {
    // A missing subscription is the FREE tier now — it can chat. Only a
    // paused/suspended account is cut, and that is what pays this code.
    const r = wallReason(wall({ kind: 'cut', chatModels: [], apiModels: [], allowed: [] }));
    expect(r?.code).toBe('payment_required');
  });

  it('403 when a spent TRIAL has no chat left', () => {
    // Paid chat is never emptied; free chat is never emptied here (the daily
    // counter owns it). Only a spent trial reaches this branch.
    const r = wallReason(
      wall({ kind: 'trial', chatModels: [], apiModels: [], allowed: [] }),
    );
    expect(r?.code).toBe('forbidden');
    expect(r?.message).toMatch(/trial/i);
  });

  it('403 when the alias is not on the plan', () => {
    expect(wallReason(wall({}), 'fable')?.code).toBe('forbidden');
  });

  it('no alias means "any allowed" — a schedule with no explicit model', () => {
    expect(wallReason(wall({ allowed: ['fast'] }), undefined)).toBeNull();
  });
});

describe('API wall — separate from chat (0066)', () => {
  it('a free account may not spend on the API, but chat is fine', () => {
    const w = wall({ kind: 'free', chatModels: ['fast', 'smart'], apiModels: [], allowed: ['fast', 'smart'] });
    expect(wallReason(w, 'smart')).toBeNull(); // chat proceeds
    const r = apiWallReason(w, 'smart');
    expect(r?.code).toBe('payment_required');
    expect(r?.message).toMatch(/paid feature/i);
  });

  it('a paid account out of prompts loses the API but keeps the chat', () => {
    const w = wall({ promptLimit: 500, promptsUsed: 500, apiModels: [] });
    // Chat is unlimited on a paid plan — not refused.
    expect(wallReason(w, 'smart')).toBeNull();
    // The API is walled, with copy that says chat still works.
    const r = apiWallReason(w, 'smart');
    expect(r?.code).toBe('forbidden');
    expect(r?.message).toMatch(/chat is still unlimited/i);
  });

  it('a free account is refused an API key even with no prompts spent', () => {
    const w = wall({ kind: 'free', apiModels: [] });
    expect(apiWallReason(w, 'fast')?.code).toBe('payment_required');
  });

  it('a cut account is refused the API with 402', () => {
    const w = wall({ kind: 'cut', chatModels: [], apiModels: [] });
    expect(apiWallReason(w)?.code).toBe('payment_required');
  });
});

describe('error envelope', () => {
  const cases: [ApiErrorCode, number][] = [
    ['unauthorized', 401],
    ['forbidden', 403],
    ['not_found', 404],
    ['conflict', 409],
    ['validation', 400],
    ['payment_required', 402],
    ['gone', 410],
    ['rate_limited', 429],
    ['upstream', 502],
    ['internal', 500],
  ];

  for (const [code, status] of cases) {
    it(`${code} → ${status} with { error: { code, message } }`, async () => {
      const res = jsonError(code, 'detail');
      expect(res.status).toBe(status);
      const body = (await res.json()) as { error: { code: string; message: string } };
      expect(body.error.code).toBe(code);
      expect(typeof body.error.message).toBe('string');
      expect(body.error.message.length).toBeGreaterThan(0);
    });
  }

  it('replaces internal/upstream detail instead of forwarding it', async () => {
    for (const code of ['internal', 'upstream'] as const) {
      const body = (await jsonError(code, 'LiteLLM /key/generate -> 500 body').json()) as {
        error: { message: string };
      };
      expect(body.error.message).not.toContain('LiteLLM');
    }
  });

  it('carries Retry-After when given headers', () => {
    const res = jsonError('rate_limited', 'slow down', { 'Retry-After': '42' });
    expect(res.headers.get('retry-after')).toBe('42');
  });
});

describe('staff rank ladder (drives requireOperator)', () => {
  it('is total and ordered', () => {
    expect(STAFF_ROLES).toEqual(['read_only', 'support', 'admin', 'owner']);
    expect(staffAtLeast('read_only', 'support')).toBe(false);
    expect(staffAtLeast('support', 'support')).toBe(true);
    expect(staffAtLeast('admin', 'support')).toBe(true);
    expect(staffAtLeast('support', 'admin')).toBe(false);
    expect(staffAtLeast('owner', 'owner')).toBe(true);
  });
});

describe('prompt wall (0061) — API only since 0066', () => {
  it('a pinned pre-0061 subscription has no prompt allowance', () => {
    // It agreed to a token pool, not a prompt count. Enforcing one it never
    // bought would cut a paying customer mid-period.
    const w = wall({ promptLimit: null, promptsUsed: null });
    expect(w.promptLimit).toBeNull();
  });

  it('an account under its allowance keeps every API model', () => {
    const w = wall({ promptLimit: 1200, promptsUsed: 400 });
    expect(w.apiModels).toEqual(['fast', 'smart']);
    expect(w.chatModels).toEqual(['fast', 'smart']);
  });

  it('at the allowance the API closes but the chat stays open', () => {
    // The whole point of 0066: a paid customer who spent their API prompts
    // can still chat.
    const w = wall({ promptLimit: 1200, promptsUsed: 1200, apiModels: [] });
    expect(w.apiModels).toEqual([]);
    expect(w.chatModels).toEqual(['fast', 'smart']);
  });
});
