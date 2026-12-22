/**
 * Seasonal promotions — the single source of truth for discount windows.
 *
 * A seasonal sale is a PRICE discount on subscriptions, not a change to
 * the plan catalog: `plans.price_cents` stays the list price so entitlements,
 * overage maths, admin reporting and every historical invoice keep their
 * meaning.
 *
 * WHERE IT IS APPLIED:
 *
 *   display   `promoView()` projects the discount onto the customer-facing
 *             summary, so the page and the charge read the same number.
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
}

/**
 * December 2026 — 20% off every plan, all month.
 *
 * `endsAt` is exclusive and written as 1 January 00:00, so the sale covers all
 * of 31 December and closes exactly at Tunisian midnight going into the new
 * year. Tunisia is UTC+1 year-round, so the offset is exact (same reasoning as
 * the Tunis-day helpers in lib/entitlements/quota.ts).
 *
 * It applies to NEW checkouts only — the FIRST billing cycle. The manual
 * rail applies the discount to the payment row for the period it covers.
 * An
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
 * The USD side, for the price a customer READS in dollars.
 *
 * It is the same percentage off the same list price, not a conversion of the
 * dinar figure: 0037 keeps the two prices independent, and deriving one from
 * the other produced a "sale" that charged more than the list. Zero and
 * negative prices are returned untouched — the hidden trial must never acquire
 * a negative price from rounding.
 *
 * This is display for the dollar price. `tests/promo.test.ts` pins the
 * current sale.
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
  };
}

