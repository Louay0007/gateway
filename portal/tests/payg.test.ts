import { describe, it, expect } from 'vitest';

import {
  PAYG_PACKS,
  MAX_PROMPT_RATE,
  PRO_PROMPT_RATE,
  effectivePromptLimit,
  packBeatsSubscription,
  packById,
  packRateMillimes,
  paygMessage,
} from '@/lib/payg/policy';

describe('pay-as-you-go packs', () => {
  it('publishes four packs, larger packs cheaper per prompt', () => {
    expect(PAYG_PACKS.map((p) => p.id)).toEqual(['payg-100', 'payg-250', 'payg-500', 'payg-1000']);
    expect(PAYG_PACKS.map((p) => p.prompts)).toEqual([100, 250, 500, 1000]);
    const rates = PAYG_PACKS.map(packRateMillimes);
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i]!).toBeLessThan(rates[i - 1]!);
    }
  });

  it('every pack costs more per prompt than both subscription rates', () => {
    // Pro 40 DT / 1,000 = 0.040 DT/prompt; Max 70 DT / 2,000 = 0.035.
    expect(PRO_PROMPT_RATE).toBeCloseTo(40, 5);
    expect(MAX_PROMPT_RATE).toBeCloseTo(35, 5);
    for (const pack of PAYG_PACKS) {
      expect(packBeatsSubscription(pack), pack.id).toBe(true);
    }
  });

  it('prices the packs as published', () => {
    expect(PAYG_PACKS.map((p) => p.priceTndMillimes)).toEqual([6000, 13000, 24000, 44000]);
  });

  it('looks a pack up by id and returns null for an unknown one', () => {
    expect(packById('payg-500')?.prompts).toBe(500);
    expect(packById('nope')).toBeNull();
  });

  it('writes the WhatsApp message with prompts and price', () => {
    expect(paygMessage(PAYG_PACKS[0]!)).toContain('100 extra prompts');
    expect(paygMessage(PAYG_PACKS[0]!)).toContain('6 DT');
    expect(paygMessage(PAYG_PACKS[3]!)).toContain('1,000 extra prompts');
    expect(paygMessage(PAYG_PACKS[3]!)).toContain('44 DT');
  });
});

describe('effective prompt limit', () => {
  it('adds top-ups to the plan allowance', () => {
    expect(effectivePromptLimit(1000, 250)).toBe(1250);
    expect(effectivePromptLimit(2000, 1000)).toBe(3000);
    expect(effectivePromptLimit(1000, 0)).toBe(1000);
  });

  it('keeps a plan with no published allowance unlimited', () => {
    expect(effectivePromptLimit(null, 500)).toBeNull();
    expect(effectivePromptLimit(0, 500)).toBeNull();
  });

  it('ignores a nonsensical top-up count', () => {
    expect(effectivePromptLimit(1000, -5)).toBe(1000);
    expect(effectivePromptLimit(1000, Number.NaN)).toBe(1000);
  });
});
