/**
 * Pay-as-you-go prompt packs — the PURE rules (no db, no env, no clock).
 *
 * A customer who finishes the month's prompts buys a pack over WhatsApp.
 * Staff confirm the payment and grant it from the console; the wall adds
 * the pack's prompts to the plan allowance until the period ends.
 *
 * THE PRICE RULE. A pack must cost MORE per prompt than the subscription
 * it tops up — otherwise nobody buys the subscription. The subscription
 * rates are Pro 40 DT / 1,000 = 0.040 DT/prompt and Max 70 DT / 2,000 =
 * 0.035 DT/prompt (0077). Every pack below is priced above BOTH, and
 * bigger packs are cheaper per prompt than smaller ones, so the ladder
 * still rewards buying in bulk.
 *
 *   100 prompts   6 DT  → 0.060 DT/prompt  (+50% over Pro, +71% over Max)
 *   250 prompts  13 DT → 0.052 DT/prompt  (+30% over Pro, +49% over Max)
 *   500 prompts  24 DT → 0.048 DT/prompt  (+20% over Pro, +37% over Max)
 *   1,000 prompts 44 DT → 0.044 DT/prompt  (+10% over Pro, +26% over Max)
 *
 * `priceTndMillimes` is the price in millimes (1 DT = 1,000 millimes),
 * the same unit `plans.price_tnd_millimes` uses.
 */

export interface PaygPack {
  /** Stable id used in the WhatsApp message and the grant request. */
  id: string;
  /** Prompts the pack adds to the plan allowance. */
  prompts: number;
  /** Price in millimes (1,000 = 1 DT). */
  priceTndMillimes: number;
}

/** The subscription per-prompt rates a pack must beat (0077). */
export const PRO_PROMPT_RATE = 40_000 / 1_000; // 0.040 DT/prompt
export const MAX_PROMPT_RATE = 70_000 / 2_000; // 0.035 DT/prompt

export const PAYG_PACKS: PaygPack[] = [
  { id: 'payg-100', prompts: 100, priceTndMillimes: 6_000 },
  { id: 'payg-250', prompts: 250, priceTndMillimes: 13_000 },
  { id: 'payg-500', prompts: 500, priceTndMillimes: 24_000 },
  { id: 'payg-1000', prompts: 1000, priceTndMillimes: 44_000 },
];

export function packById(id: string): PaygPack | null {
  return PAYG_PACKS.find((p) => p.id === id) ?? null;
}

/** DT per prompt for a pack, in millimes per prompt. */
export function packRateMillimes(pack: PaygPack): number {
  return pack.priceTndMillimes / pack.prompts;
}

/** True when the pack costs more per prompt than both subscription rates. */
export function packBeatsSubscription(pack: PaygPack): boolean {
  const rate = packRateMillimes(pack);
  return rate > PRO_PROMPT_RATE && rate > MAX_PROMPT_RATE;
}

/** The effective allowance: plan prompts plus every active top-up. */
export function effectivePromptLimit(
  catalogLimit: number | null,
  topupPrompts: number,
): number | null {
  if (catalogLimit === null || !Number.isFinite(catalogLimit) || catalogLimit <= 0) {
    return null;
  }
  const extra = Number.isFinite(topupPrompts) && topupPrompts > 0 ? Math.floor(topupPrompts) : 0;
  return catalogLimit + extra;
}

/** The WhatsApp message a customer sends when buying a pack. */
export function paygMessage(pack: PaygPack): string {
  const dt = pack.priceTndMillimes / 1000;
  return `Hello Zaino, I would like to buy ${pack.prompts.toLocaleString('en-US')} extra prompts for ${dt} DT (pay as you go).`;
}
