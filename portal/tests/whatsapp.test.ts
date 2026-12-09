/**
 * The WhatsApp channel — one number, one link, nothing about the buyer.
 *
 * This is the rail a Tunisian customer without a working international card
 * reaches, so it is now a PAYMENT path rather than a support nicety, and it
 * appears on the footer, /contact, the paywall and the payment dialog. Four
 * copies of a phone number is four chances to have one of them wrong, so all
 * four read `lib/whatsapp.ts` and this file pins the parts that matter.
 */

import { describe, it, expect } from 'vitest';
import { whatsappHref } from '@/components/dashboard/payment-method-dialog';
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from '@/lib/whatsapp';
import type { PlanSummary } from '@/lib/billing/state';

const pro = {
  code: 'pro',
  name: 'Zaino Pro',
  priceCents: 1600,
  priceTndMillimes: 40_000,
} as PlanSummary;

describe('the WhatsApp link', () => {
  it('names the plan, so the customer does not have to', () => {
    const href = whatsappHref(pro);
    expect(href.startsWith(`https://wa.me/${WHATSAPP_NUMBER}?text=`)).toBe(true);
    expect(decodeURIComponent(href)).toContain('Zaino Pro');
  });

  it('carries nothing about the person', () => {
    // The only thing the message may contain is what they clicked on screen:
    // no email, no account id. Sending an identifier to a chat platform is a
    // disclosure the customer never asked for.
    const text = decodeURIComponent(whatsappHref(pro));
    expect(text).not.toMatch(/@/);
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i);
  });

  it('degrades to a bare link with nothing to say', () => {
    expect(whatsappLink()).toBe(`https://wa.me/${WHATSAPP_NUMBER}`);
  });

  it('prints the same number it dials', () => {
    // A display string that disagrees with the link is a support line that
    // reaches nobody, and it looks correct on screen.
    expect(WHATSAPP_DISPLAY.replace(/\D/g, '')).toBe(WHATSAPP_NUMBER);
    expect(WHATSAPP_NUMBER).toMatch(/^\d{11}$/);
  });
});
