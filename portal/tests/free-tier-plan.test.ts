import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

import { CHAT_DAILY_FREE, FREE_TIER } from '@/lib/pricing/facts';

/**
 * The free tier lives in two places that must agree: migration 0066 (the row
 * the runtime enforces) and lib/pricing/facts.ts (the number the page
 * prints). A page that quotes 30 against a wall that enforces 20 is worse
 * than no free tier — the user hits a limit they were told they would not.
 *
 * This reads the migration and pins the two together.
 */
const sql = readFileSync('db/migrations/0066_free_tier_daily_chat.sql', 'utf8');

describe('the free tier migration', () => {
  it('creates the daily meter with a per-user, per-day primary key', () => {
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS chat_daily_usage');
    expect(sql).toContain('PRIMARY KEY (user_id, day)');
    expect(sql).toContain('messages   integer');
  });

  it('adds the plan column additively', () => {
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS chat_daily_limit');
    expect(sql).toContain('NOT NULL DEFAULT 0');
  });

  it('inserts a non-public free row', () => {
    expect(sql).toContain("'free', 'Free'");
    // Non-public: the checkout chooser must never offer it.
    expect(sql).toMatch(/FALSE,\s*0,/); // public = FALSE, sort_order = 0
    expect(sql).toContain('WHERE code = \'free\'');
  });

  it('gives free no API keys and a real token ceiling', () => {
    // max_keys = 0 (the decision: free has no API keys).
    expect(sql).toMatch(/0, 13000,\s*ARRAY\['fast','smart'\]/);
    // A non-empty token ceiling (0061's guard reads empty as UNLIMITED).
    expect(sql).toContain("'{\"smart\": 3000000}'::jsonb");
  });

  it('sets the daily cap ON the free row to the published number', () => {
    // The INSERT ends the VALUES with the daily cap; the guard re-checks it.
    expect(sql).toContain('30\n);');
    expect(CHAT_DAILY_FREE).toBe(30);
    expect(FREE_TIER.dailyMessages).toBe(30);
  });

  it('guards that only free carries a daily cap', () => {
    expect(sql).toContain("IF bad IS DISTINCT FROM ARRAY['free'] THEN");
    expect(sql).toContain('paid/trial plans must not have a daily chat cap');
  });

  it('guards that the three sellables are untouched', () => {
    expect(sql).toContain('expected exactly 3 public (sellable) plans');
  });
});

describe('the published free tier', () => {
  it('is chat only, on fast and smart', () => {
    expect(FREE_TIER.code).toBe('free');
    expect(FREE_TIER.maxKeys).toBe(0);
    expect(FREE_TIER.prompts).toBe(0);
    expect(FREE_TIER.models).toEqual(['fast', 'smart']);
  });
});
