/**
 * The Zaino Assistant's entire world, as one string.
 *
 * WHY A MODULE AND NOT A TABLE. There is no persona store in this product
 * (`chat_presets` is keyed by `user_id`; an anonymous marketing visitor has
 * none). A plain module is the same pattern `lib/content/faq.ts` and
 * `lib/pricing/facts.ts` already use for published copy: pure, no imports, one
 * copy, unit-testable, and greppable when a page changes.
 *
 * WHY EVERY NUMBER IS COPIED FROM A NAMED SOURCE. This file is what the model
 * answers from, so a drifted price here is a quote given to a buyer. Each
 * block cites the file it came from, and `tests/assistant-knowledge.test.ts`
 * re-derives the plan figures and the trial length from `lib/pricing/facts.ts`
 * so a catalog change that forgets this file fails CI instead of shipping a
 * wrong price to a prospect.
 *
 * It is deliberately NOT imported by the product chat surface: a signed-in
 * customer must never be answered from the brochure.
 */

import { PLAN_FACTS, CHAT_DAILY_FREE } from "@/lib/pricing/facts";
import { WHATSAPP_DISPLAY } from "@/lib/whatsapp";

/** How the WhatsApp number is written in an answer ("message us on WhatsApp"). */
export const ASSISTANT_CONTACT = `WhatsApp ${WHATSAPP_DISPLAY} (Mon–Sat, Tunis time)`;

/** Billing address quoted only for invoices/receipts, not for support. */
export const ASSISTANT_BILLING_EMAIL = "team@zaino-ai.com";

function planLine(plan: (typeof PLAN_FACTS)[number]): string {
  const priceDt = plan.priceTndMillimes / 1000;
  const priceUsd = plan.priceUsdCents / 100;
  // A priced plan states its price and allowance. Only an unpriced plan
  // (Enterprise) is a contract — Unlimited has prompts: null too, but it is
  // priced, and calling it "custom" would hide the $80–$130 band.
  const price =
    plan.priceTndMillimes > 0
      ? plan.priceTndMaxMillimes
        ? `${priceDt}–${plan.priceTndMaxMillimes / 1000} DT per month (about $${priceUsd}–$${(plan.priceUsdMaxCents ?? plan.priceUsdCents) / 100}), ${plan.poolLabel}`
        : `${priceDt} DT per month (about $${priceUsd}), ${plan.poolLabel}`
      : "a custom contract, quoted on request";
  return `- ${plan.name}: ${price}. ${plan.forWhom} Included models: ${plan.models.join(", ")}. Keys: ${plan.maxKeys}.`;
}

/**
 * The knowledge block. Built at module load from the catalog so the numbers
 * cannot be typed twice; the prose around them is the part a human edits.
 */
export const ASSISTANT_KNOWLEDGE = [
  "# Zaino AI — what we are",
  "Zaino AI is an LLM gateway for developers and teams in Tunisia and the Maghreb. You get one API key and one monthly prompt allowance per plan, and you talk to every model through the OpenAI and Anthropic wire formats, so your existing SDKs and tools work unchanged. We are Tunis-based and remote.",
  "",
  "# Plans and prices",
  ...PLAN_FACTS.map(planLine),
  `- There is also a FREE tier: ${CHAT_DAILY_FREE} chat messages a day on the Fast and Smart models, no card, no API keys. Messages reset at midnight, Tunis time. It is what every new account has before paying.`,
  "- There is no time-limited trial: the free tier never expires, and API access needs a paid plan.",
  "",
  "# How billing works",
  "- Every paid plan is arranged over WhatsApp with the team and activated by hand; there is no online checkout button.",
  "- You buy prompts for the API, not tokens — and paid chat is UNLIMITED.",
  "- The monthly prompt allowance counts API usage only: messages you send with an API key (Claude Code, VS Code, the SDKs). Chat messages never count against it, so a heavy chat user cannot spend their API prompts.",
  "- On the free tier, chat is capped at 30 messages a day; paid plans lift that cap entirely.",
  "- One message you send to the API is one prompt.",
  "- Tool calls, retried requests and replayed conversations do not count as extra prompts.",
  "- Tokens are metered and shown on the dashboard so you can see the cost, but they never limit you.",
  "- Only successful inference counts. Failed requests never consume a prompt.",
  "- When the month's API prompts run out, the API pauses until renewal but chat keeps working. On the free tier, when the day's messages run out, chat resets at midnight.",
  "- You can change plan or cancel at any time from the dashboard. Cancel, and the account falls back to the free tier rather than losing access. A plan change takes effect immediately for limits; the price is settled at the next renewal, with no surprise mid-month charge.",
  "",
  "# Models",
  "Plans unlock tiers rather than a single engine. Zaino Pro reaches fast, smart and frontier. Zaino Max adds fable, the long-horizon agent tier. Every model a plan includes is served at full capability, with no throttled variant and no smaller context window. We do not publish upstream vendor model names: the tiers are the product and they survive a model swap.",
  "",
  "# Data and security",
  "Every request is TLS-encrypted end to end. We do not log prompt or response bodies, and we do not train on your data. The spend ledger records token counts and cost, never content.",
  "",
  "# Getting started",
  "Create a free account to chat. For API access, arrange a paid plan on WhatsApp, then mint an API key from the dashboard. The docs show the one-line change to point an existing OpenAI or Anthropic client at Zaino.",
  "",
  "# Contacting a human",
  `- WhatsApp ${WHATSAPP_DISPLAY} — the fastest route, Mon–Sat on Tunis time. This is the right answer for custom pricing, contracts, refunds, a stuck payment, or a problem with the product.`,
  `- Email ${ASSISTANT_BILLING_EMAIL} — for invoices, receipts and anything with an attachment.`,
  "- We are a small team: there is no sales queue and no ticket system. A message reaches someone who can change the product.",
  "",
  "# What this assistant will not do",
  "It does not quote prices outside the list above, promise discounts, discuss other companies, or give legal, medical or financial advice. For anything not covered here, it points the visitor to WhatsApp.",
].join("\n");
