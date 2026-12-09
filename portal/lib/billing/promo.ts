/**
 * Seasonal promotions — the single source of truth for discount windows.
 *
 * A seasonal sale is a PRICE discount on subscriptions, not a change to
 * the plan catalog: `plans.price_cents` stays the list price so entitlements,
 * overage maths, admin reporting and every historical invoice keep their
 * meaning.
 *
 * WHERE IT IS APPLIED — two rails, two mechanisms, one percentage:
 *
 *   display   `promoView()` projects the discount onto the customer-facing
 *             summary, so the page and the charge read the same number.
 *   card      `providerDiscountCode()` — the processor charges the product's
 *             own price, so the discount must travel as a Dodo discount code.
 *             We never compute what a card will be charged.
 *   transfer  the amount is written into the payment row by whoever records
 *             the transfer, from the same helpers.
 *
 * Pure by design (no db, no env, no clock captured at import) so the window
 * and the arithmetic are unit-testable with an injected `now`.
 */

export interface Promo {
  code: string;
  label: string;
  /** Whole percentage off the list price, e.g. 30 for −30%. */
  percentOff: number;
  /** ISO-8601 with offset. */
  startsAt: string;
  /** ISO-8601 with offset. Exclusive: the sale is over at this instant. */
  endsAt: string;
  /**
   * The provider-side discount code that applies this sale on the CARD
   * rail, or null when the processor has none.
   *
   * TWO RAILS, ONE SALE. The manual rail applies `percentOff` to the dinar
   * amount itself, once, when the payment row is created. The card rail
   * cannot: Dodo charges the product's own price, and a percentage we
   * computed here would never reach it. So the same sale is ALSO a discount
   * code at Dodo, created with its own `expires_at` and restricted to the
   * plan products — which means the processor, not this file, is what stops
   * a sale from outliving its window.
   *
   * The percent must match on both sides or the two rails quote different
   * prices for the same plan. `tests/promo.test.ts` pins that.
   */
  providerCode: string | null;
}

/**
 * December 2026 — 20% off every plan, all month.
 *
 * `endsAt` is exclusive and written as 1 January 00:00, so the sale covers all
 * of 31 December and closes exactly at Tunisian midnight going into the new
 * year. Tunisia is UTC+1 year-round, so the offset is exact (same reasoning as
 * the Tunis-day helpers in lib/entitlements/quota.ts).
 *
 * It applies to NEW checkouts only — the FIRST billing cycle. On the card
 * rail that is `subscription_cycles: 1` on the Dodo discount, so the
 * renewal bills list price; the manual rail applies the discount to the
 * payment row for the period it covers, which is the same thing. An
 * existing subscription renews on the terms 0060 pinned for it, which is
 * what the grandfathering work exists for — re-pricing a live period would
 * move the terms of a month somebody already paid for.
 */
export const DECEMBER_PROMO: Promo = {
  code: 'december-2026',
  label: 'December — 20% off',
  percentOff: 20,
  startsAt: '2026-12-01T00:00:00+01:00',
  endsAt: '2027-01-01T00:00:00+01:00',
  // Created at Dodo 2026-12-09, restricted to the two plan products, with
  // subscription_cycles=1 and expires_at 2027-01-01T00:00:00+01:00.
  //
  // At Dodo this code's `amount` is 2000 — i.e. 20% expressed in BASIS
  // POINTS. Sending 20 there means 0.2%, which took three cents off a $16
  // plan and still looked like a sale. If this percentage ever changes, the
  // dashboard value must be `percentOff * 100`, and it has to be checked on
  // the hosted checkout page (the API echoes the number back either way).
  providerCode: 'ZAINO-DEC20',
};

/** What a plan summary carries when the sale is live. */
export interface PromoView {
  code: string;
  label: string;
  percentOff: number;
  /** The catalog price before the discount, in integer cents. */
  originalPriceCents: number;
  /** The price the customer actually pays, in integer cents. */
  priceCents: number;
  /** The catalog price before the discount, in dinars (millimes). */
  originalPriceMillimes: number | null;
  /** What the customer transfers, in dinars (millimes). */
  priceMillimes: number | null;
  endsAt: string;
  /** The provider-side discount code for the card rail, or null. */
  providerCode: string | null;
}

/** True while `now` is inside the sale window. `endsAt` is exclusive. */
export function promoActive(now: Date = new Date(), promo: Promo = DECEMBER_PROMO): boolean {
  const t = now.getTime();
  return t >= Date.parse(promo.startsAt) && t < Date.parse(promo.endsAt);
}

/**
 * Apply the promotion to a list price, in DINARS (millimes).
 *
 * WHY DINARS AND NOT CENTS. The price a Tunisian customer reads and pays is
 * `plans.price_tnd_millimes`; `price_cents` is the dollar list price for the
 * card rail. Discounting the cents and converting produced nonsense: at
 * 3.1 TND/USD, 20% off $29 rounds back to 72 DT against a 70 DT list — the
 * sale charged MORE than the list. The dinar ask is the number on the page, so
 * it is the number the percentage comes off.
 *
 * Rounded to the nearest dinar: "32 DT" and "56 DT" are what a buyer can
 * check, and a millime-level discount is not worth the arithmetic surprise.
 */
export function promoPriceMillimes(
  listMillimes: number,
  now: Date = new Date(),
  promo: Promo = DECEMBER_PROMO,
): number {
  if (!Number.isFinite(listMillimes) || listMillimes <= 0) return listMillimes;
  if (!promoActive(now, promo)) return listMillimes;
  const discounted = (listMillimes * (100 - promo.percentOff)) / 100;
  return Math.round(discounted / 1000) * 1000;
}

/**
 * The USD side, for the price a customer READS on the card rail.
 *
 * It is the same percentage off the same list price, not a conversion of the
 * dinar figure: 0037 keeps the two prices independent, and deriving one from
 * the other produced a "sale" that charged more than the list. Zero and
 * negative prices are returned untouched — the hidden trial must never acquire
 * a negative price from rounding.
 *
 * This is display only for the card rail. What Dodo actually charges comes
 * from `providerCode` (see `providerDiscountCode` below), and Dodo's own
 * rounding is what applies. The two agree to the cent for round percentages;
 * `tests/promo.test.ts` pins the current sale.
 */
export function promoPriceCents(
  listPriceCents: number,
  now: Date = new Date(),
  promo: Promo = DECEMBER_PROMO,
): number {
  if (listPriceCents <= 0 || !promoActive(now, promo)) return listPriceCents;
  return Math.round((listPriceCents * (100 - promo.percentOff)) / 100);
}

/**
 * Project a catalog price onto the customer-facing promo shape.
 *
 * Returns null outside the window (or for a free plan), so callers can use
 * `plan.promo?.priceCents ?? plan.priceCents` without a second date check.
 */
export function promoView(
  listPriceCents: number,
  now: Date = new Date(),
  promo: Promo = DECEMBER_PROMO,
  listPriceMillimes: number | null = null,
): PromoView | null {
  if (listPriceCents <= 0 || !promoActive(now, promo)) return null;
  return {
    code: promo.code,
    label: promo.label,
    percentOff: promo.percentOff,
    originalPriceCents: listPriceCents,
    priceCents: promoPriceCents(listPriceCents, now, promo),
    originalPriceMillimes: listPriceMillimes,
    priceMillimes:
      listPriceMillimes !== null ? promoPriceMillimes(listPriceMillimes, now, promo) : null,
    endsAt: promo.endsAt,
    providerCode: promo.providerCode,
  };
}

/**
 * The discount code to attach to a card checkout, or null.
 *
 * Gated on the WINDOW here, not left to the processor alone: the code has its
 * own `expires_at` at Dodo, so this is belt and braces, and it is what keeps
 * the two rails switching over at the same instant. A code that Dodo has
 * already let expire makes the whole checkout fail (`NOT_FOUND: Discount code
 * '…' doesn't exist`), so never send one outside the window.
 */
export function providerDiscountCode(
  now: Date = new Date(),
  promo: Promo = DECEMBER_PROMO,
): string | null {
  if (!promoActive(now, promo)) return null;
  return promo.providerCode;
}
