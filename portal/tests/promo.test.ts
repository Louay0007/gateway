/**
 * Seasonal promotion tests — the money arithmetic before money moves.
 *
 * The December sale reaches the customer through THREE paths and all of them
 * have to agree:
 *
 *   1. the plan summary (`promoView`) — what every page PRINTS;
 *   2. the checkout session (`providerDiscountCode`) — what Dodo CHARGES,
 *      which is the product's own price less the discount code, not a number
 *      we compute;
 *   3. the manual payment row (`promoPriceMillimes`) — what a staff-approved
 *      transfer asks for.
 *
 * THE DINAR SIDE IS THE ONE THAT MATTERS to a Tunisian buyer. A percentage
 * that only touches `price_cents` is a discount nobody sees — and after
 * conversion it can be a price INCREASE, which is what the Halloween-era code
 * did.
 */

import { describe, expect, it } from 'vitest';
import {
  DECEMBER_PROMO,
  promoActive,
  promoPriceCents,
  promoPriceMillimes,
  promoView,
  providerDiscountCode,
} from '@/lib/billing/promo';
import { summarizePlan } from '@/lib/billing/state';

const INSIDE = new Date('2026-12-15T12:00:00+01:00');
const BEFORE = new Date('2026-11-30T23:59:59+01:00');
const AT_END = new Date('2027-01-01T00:00:00+01:00');

describe('promoActive — the window', () => {
  it('opens at 1 December 00:00 Tunisia time (inclusive)', () => {
    expect(promoActive(new Date('2026-12-01T00:00:00+01:00'))).toBe(true);
    expect(promoActive(BEFORE)).toBe(false);
  });

  it('covers all of 31 December and closes at New Year midnight (exclusive)', () => {
    expect(promoActive(new Date('2026-12-31T23:59:59+01:00'))).toBe(true);
    expect(promoActive(AT_END)).toBe(false);
  });

  it('is 20% for the whole of December', () => {
    expect(DECEMBER_PROMO.percentOff).toBe(20);
    expect(DECEMBER_PROMO.startsAt).toBe('2026-12-01T00:00:00+01:00');
    expect(DECEMBER_PROMO.endsAt).toBe('2027-01-01T00:00:00+01:00');
  });
});

describe('promoPriceMillimes — 20% off the DINAR price', () => {
  // The numbers a Tunisian customer reads: Zaino Pro 40 DT, Zaino Max 70 DT.
  it('discounts Zaino Pro 40 DT -> 32 DT', () => {
    expect(promoPriceMillimes(40_000, INSIDE)).toBe(32_000);
  });

  it('discounts Zaino Max 70 DT -> 56 DT', () => {
    expect(promoPriceMillimes(70_000, INSIDE)).toBe(56_000);
  });

  it('NEVER charges more than the list price', () => {
    // The Halloween-era code discounted USD cents and then converted at 3.1,
    // so 20% off $29 became 72 DT against a 70 DT list — a "sale" that took
    // an extra two dinars. This is the assertion that stops that returning.
    for (const list of [39_000, 40_000, 50_000, 70_000]) {
      expect(promoPriceMillimes(list, INSIDE), `${list}`).toBeLessThan(list);
    }
  });

  it('rounds to whole dinars — a figure a buyer can check', () => {
    // 39 DT - 20% = 31.2 -> 31 DT
    expect(promoPriceMillimes(39_000, INSIDE)).toBe(31_000);
  });

  it('leaves free, zero and negative prices untouched', () => {
    expect(promoPriceMillimes(0, INSIDE)).toBe(0);
    expect(promoPriceMillimes(-100, INSIDE)).toBe(-100);
    expect(promoPriceMillimes(Number.NaN, INSIDE)).toBe(Number.NaN);
  });

  it('returns the list price outside the window', () => {
    expect(promoPriceMillimes(40_000, BEFORE)).toBe(40_000);
    expect(promoPriceMillimes(40_000, AT_END)).toBe(40_000);
  });
});

describe('promoPriceCents — the card rail', () => {
  it('takes the same percentage off the dollar price', () => {
    expect(promoPriceCents(1600, INSIDE)).toBe(1280);
    expect(promoPriceCents(2900, INSIDE)).toBe(2320);
  });

  it('leaves free and negative prices untouched', () => {
    expect(promoPriceCents(0, INSIDE)).toBe(0);
    expect(promoPriceCents(-100, INSIDE)).toBe(-100);
  });

  it('returns the list price outside the window', () => {
    expect(promoPriceCents(1600, BEFORE)).toBe(1600);
    expect(promoPriceCents(2900, AT_END)).toBe(2900);
  });
});

describe('promoView — what the UI renders', () => {
  it('carries both currencies while live', () => {
    const view = promoView(1600, INSIDE, DECEMBER_PROMO, 40_000);
    expect(view).toMatchObject({
      code: 'december-2026',
      label: 'December — 20% off',
      percentOff: 20,
      originalPriceCents: 1600,
      priceCents: 1280,
      originalPriceMillimes: 40_000,
      priceMillimes: 32_000,
      endsAt: '2027-01-01T00:00:00+01:00',
    });
  });

  it('is null outside the window, so callers fall back to list price', () => {
    expect(promoView(1600, BEFORE)).toBeNull();
    expect(promoView(1600, AT_END)).toBeNull();
  });

  it('is null for the free plan', () => {
    expect(promoView(0, INSIDE)).toBeNull();
  });
});

describe('summarizePlan — promo projection', () => {
  const row = {
    code: 'starter',
    name: 'Starter',
    description: null,
    priceCents: 1500,
    interval: 'month',
    includedSpendCents: 2000,
    hardCapCents: 10000,
    rpmLimit: 60,
    tpmLimit: 200000,
    maxConcurrentRequests: 5,
    maxKeys: 3,
    rateMultiplierBps: 13000,
    models: ['fast'],
    tokenLimits: { fast: 100_000_000 },
  };

  it('keeps the list price and adds the discount', () => {
    const summary = summarizePlan(row, INSIDE);
    expect(summary.priceCents).toBe(1500);
    // 1500 cents - 20%
    expect(summary.promo?.priceCents).toBe(1200);
    expect(summary.promo?.originalPriceCents).toBe(1500);
  });

  it('projects no promo outside the window', () => {
    const summary = summarizePlan(row, AT_END);
    expect(summary.priceCents).toBe(1500);
    expect(summary.promo).toBeNull();
  });
});


describe('the checkout charge matches the card', () => {
  it('a manual payment asks for the DISCOUNTED dinar amount', () => {
    // The whole point: what the card says and what the payment row asks for
    // must be the same number. Before this, the promo discounted USD cents
    // and converted, so Max asked for 72 DT while its card said 56.
    const pro = promoView(1600, INSIDE, DECEMBER_PROMO, 40_000);
    const max = promoView(2900, INSIDE, DECEMBER_PROMO, 70_000);
    expect(pro?.priceMillimes).toBe(32_000);
    expect(max?.priceMillimes).toBe(56_000);
    // The dinar ask is what the payment row records.
    expect(pro?.priceMillimes).toBeLessThan(40_000);
    expect(max?.priceMillimes).toBeLessThan(70_000);
  });
});

/**
 * The card rail's side of the same sale.
 *
 * Dodo charges the PRODUCT's price, so a sale that is only computed here never
 * reaches the customer's card. The code sent at session creation is what makes
 * the printed price true — and the two must switch off at the same instant, or
 * a buyer sees "−20%" and is charged full price.
 */
describe('the card rail gets the same sale', () => {
  it('attaches the provider code inside the window and nothing outside it', () => {
    expect(providerDiscountCode(INSIDE)).toBe('ZAINO-DEC20');
    // An expired code makes the whole Dodo session fail, so it must never be
    // sent once the window closes.
    expect(providerDiscountCode(BEFORE)).toBeNull();
    expect(providerDiscountCode(AT_END)).toBeNull();
  });

  it('sends the code only when the percentage and the window agree', () => {
    // A promo with a provider code but no percentage (or the reverse) would
    // charge a different amount on each rail.
    expect(promoActive(INSIDE) === (providerDiscountCode(INSIDE) !== null)).toBe(true);
    expect(DECEMBER_PROMO.percentOff).toBeGreaterThan(0);
    expect(promoView(1600, INSIDE)?.providerCode).toBe(DECEMBER_PROMO.providerCode);
  });

  it('quotes the discounted dollar price the card will actually take', () => {
    // 20% off $16 / $29, which is what the Dodo code charges on the first
    // cycle. Rounded here exactly as `promoPriceCents` does.
    expect(promoView(1600, INSIDE)?.priceCents).toBe(1280);
    expect(promoView(2900, INSIDE)?.priceCents).toBe(2320);
  });

  it('outside the window the charge is the list price again', () => {
    expect(promoView(1600, BEFORE, DECEMBER_PROMO, 40_000)).toBeNull();
    const after = promoView(2900, AT_END, DECEMBER_PROMO, 70_000);
    expect(after).toBeNull();
  });
});
