/**
 * The WhatsApp number a customer reaches — one place, because it appears on
 * the footer, /contact, every plan CTA and the paywall, and several copies of
 * a phone number is several chances to have one of them wrong.
 *
 * Pure: no db, no env, no clock. Callable from a server component and a
 * client component alike, which is why it is not inside either tree.
 */

/** Digits only, international format, no `+` — the shape `wa.me` expects. */
export const WHATSAPP_NUMBER = '21656794578';

/** How the number is PRINTED. */
export const WHATSAPP_DISPLAY = '+216 56 794 578';

/**
 * A `wa.me` link, optionally opening the chat with a message already
 * written.
 *
 * The prefilled text is what turns "message us" into an actionable button:
 * a customer who has just clicked a plan should not have to explain which
 * one. It never carries an email address, an account id or anything else
 * about the person — only the plan they are asking about, which they just
 * chose on screen.
 */
export function whatsappLink(message?: string): string {
  const base = `https://wa.me/${WHATSAPP_NUMBER}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * The conversation for a plan, already naming the plan.
 *
 * Every buy button on the site opens this chat, so a visitor never has to
 * find a checkout that can complete the purchase.
 */
export function whatsappPlanLink(planName?: string | null): string {
  const name = planName?.trim() || 'a plan';
  return whatsappLink(`Hello Zaino, I would like to buy ${name}.`);
}

/** Plan-list compatible alias for callers that hold a PlanSummary. */
export function whatsappHref(plan: { name?: string | null } | null): string {
  return whatsappPlanLink(plan?.name);
}

/**
 * A pay-as-you-go top-up request, already naming the pack.
 *
 * The customer taps a pack in the dashboard; WhatsApp opens with the pack,
 * its prompt count and its price already written, so staff only confirm
 * the payment and grant it. The message carries no account id — staff
 * match the chat to the account, as with every plan sale.
 */
export function whatsappPaygLink(pack: { prompts: number; priceTndMillimes: number }): string {
  const dt = pack.priceTndMillimes / 1000;
  return whatsappLink(
    `Hello Zaino, I would like to buy ${pack.prompts.toLocaleString('en-US')} extra prompts for ${dt} DT (pay as you go).`,
  );
}
