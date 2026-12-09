/**
 * The WhatsApp number a customer reaches — one place, because it appears on
 * the footer, /contact, the payment dialog and the paywall, and four copies
 * of a phone number is four chances to have one of them wrong.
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
