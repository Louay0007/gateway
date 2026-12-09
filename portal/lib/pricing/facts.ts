/**
 * Pricing facts — one place the public pages and the paywall agree.
 *
 * WHY. The pricing page, the landing preview, the docs TOC and the dashboard
 * paywall each stated plan numbers independently, and they drifted: at
 * different times this repo advertised 59/307 DT, 80M/32M tokens, a Pro
 * volume advantage Pro does not have, and a Halloween discount two weeks
 * after it expired. A buyer comparing three numbers on one page does not
 * conclude "a stale component" — they conclude we are careless with money.
 *
 * These are the numbers the DATABASE holds (migrations 0037 price, 0046
 * ladder). Anything that disagrees with this file is wrong, and
 * tests/pricing-facts.test.ts checks it against the shipping migrations.
 */

import { DECEMBER_PROMO, promoActive, promoPriceMillimes } from "@/lib/billing/promo";

/**
 * The free-trial length, in days — and the ONE place a page may quote it.
 *
 * It must match `plans.trial_days` for the trial row (0061 sets 3). It used to
 * be written by hand on three surfaces and two of them said SEVEN: the pricing
 * cards promised a week the product does not grant. A trial length is a
 * commercial promise, so the number lives with the other catalog facts and
 * every page reads it from here.
 */
export const TRIAL_DAYS = 3;

/** "3-day trial, no card" — the phrase every surface prints. */
export const TRIAL_LABEL = `${TRIAL_DAYS}-day trial, no card`;

/** Every plan a customer can buy. The hidden trial plan is not one. */
export const PLAN_CODES = ["pro", "max", "enterprise"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export interface PlanFacts {
  code: PlanCode;
  name: string;
  /** One line: who this is for. Competitors all do this; it converts. */
  forWhom: string;
  priceUsdCents: number;
  priceTndMillimes: number;
  /**
   * Human messages per month. THIS is the product since the prompt ladder:
   * one message the user sends = one prompt, whatever client sends it and
   * however many tool round trips it takes. Null for Enterprise, which has
   * no published number.
   */
  prompts: number | null;
  /** The phrase the cards print. Derived, never hand-written twice. */
  poolLabel: string;
  models: string[];
  maxKeys: number;
  /** What actually differs between the plans, in the buyer's words. */
  headline: string;
}

export const PLAN_FACTS: PlanFacts[] = [
  {
    code: "pro",
    name: "Zaino Pro",
    forWhom: "For work that needs the strong reasoning models, with retrieval built in.",
    priceUsdCents: 1600,
    priceTndMillimes: 40000,
    prompts: 500,
    poolLabel: "500 prompts",
    // fast + smart + frontier, with retrieval. No fable: that is what Max
    // sells, and it is the only thing that separates the two tiers.
    models: ["fast", "smart", "frontier", "embed", "embed-query", "rerank"],
    maxKeys: 5,
    headline: "Fast, Smart and Frontier — 500 prompts",
  },
  {
    code: "max",
    name: "Zaino Max",
    forWhom: "For agents and long sessions that need every model, including Fable.",
    priceUsdCents: 2900,
    priceTndMillimes: 70000,
    prompts: 1000,
    poolLabel: "1,000 prompts",
    models: ["fast", "smart", "frontier", "fable", "embed", "embed-query", "rerank"],
    maxKeys: 10,
    headline: "All four models — 1,000 prompts",
  },
  {
    code: "enterprise",
    name: "Enterprise",
    forWhom: "For a company that needs a contract, an invoice and a named contact.",
    priceUsdCents: 0,
    priceTndMillimes: 0,
    // No published allowance: Enterprise is negotiated. `null` keeps that
    // honest — a number here would be invented, and the cards print
    // "Let's talk" for exactly this reason.
    prompts: null,
    poolLabel: "Custom",
    models: ["fast", "smart", "frontier", "fable", "embed", "embed-query", "rerank"],
    maxKeys: 100,
    headline: "Custom volume, on a contract",
  },
];

/**
 * The December sale, projected onto a tier's dinar price.
 *
 * Returns null outside the window so a caller can use
 * `promo ?? { priceMillimes: plan.priceTndMillimes }` without a second date
 * check — the same contract `promoView` has, kept here because the cards read
 * `PLAN_FACTS` directly and must not import the billing layer's DB-touching
 * neighbours.
 *
 * NEW CHECKOUTS ONLY. An existing subscription renews on the terms 0060
 * pinned for it; nothing here touches a live period.
 */
export function planPromo(
  plan: PlanFacts,
  now: Date = new Date(),
): { priceMillimes: number; percentOff: number; label: string; endsAt: string } | null {
  if (plan.priceTndMillimes <= 0) return null;
  if (!promoActive(now, DECEMBER_PROMO)) return null;
  return {
    priceMillimes: promoPriceMillimes(plan.priceTndMillimes, now),
    percentOff: DECEMBER_PROMO.percentOff,
    label: DECEMBER_PROMO.label,
    endsAt: DECEMBER_PROMO.endsAt,
  };
}

/** The card the page emphasises. Pro carries the best margin per block. */
export const FEATURED_PLAN: PlanCode = "pro";

/**
 * Per-alias list rates, dollars per million blended tokens.
 *
 * These are the RETAIL rates the shop window quotes, not the operator's
 * wholesale cost (0.20 DT per 1M — see PRICING-MODEL-2026-11.md). Do not
 * "fix" this table from a supplier invoice.
 */
export const RATES: {
  alias: string;
  input: number;
  output: number;
  cacheRead: number;
  note: string;
}[] = [
  { alias: "fast", input: 1.0, output: 5.0, cacheRead: 0.1, note: "cheapest, high volume" },
  { alias: "smart", input: 3.0, output: 15.0, cacheRead: 0.3, note: "the everyday default" },
  { alias: "frontier", input: 15.0, output: 75.0, cacheRead: 1.5, note: "deepest reasoning" },
  { alias: "fable", input: 15.0, output: 75.0, cacheRead: 1.5, note: "long-horizon agents" },
];

/**
 * The comparison table, GROUPED BY JOB rather than alphabetically.
 *
 * Rows are what a buyer asks in order: what do I get, what can I call, what
 * do I pay, and how does my team use it. A flat list of features is a
 * brochure; this is a decision.
 *
 * Values are keyed by plan code rather than one field per plan, because a
 * field per plan is what rotted the last time: adding a third tier meant
 * editing every row and the compiler could not tell you which one you
 * missed. A Record forces every row to answer for every plan, and
 * tests/pricing-facts.test.ts checks that none is empty.
 */
export const COMPARISON: {
  group: string;
  rows: { label: string; values: Record<PlanCode, string> }[];
}[] = [
  {
    group: "Usage",
    rows: [
      {
        label: "Prompts per month",
        values: {
          pro: "500",
          max: "1,000",
          enterprise: "Custom"
        },
      },
      {
        label: "One prompt is",
        values: {
          pro: "1 message",
          max: "1 message",
          enterprise: "1 message"
        },
      },
      {
        label: "Counts tool calls and retries",
        values: {
          pro: "No",
          max: "No",
          enterprise: "No"
        },
      },
      {
        label: "Reset",
        values: {
          pro: "Monthly",
          max: "Monthly",
          enterprise: "Monthly"
        },
      },
      {
        label: "Failed requests billed",
        values: {
          pro: "Never",
          max: "Never",
          enterprise: "Never"
        },
      },
    ],
  },
  {
    group: "Models",
    rows: [
      {
        label: "Fast",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Smart",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Frontier",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Fable",
        values: {
          pro: "—",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Embeddings",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Rerank",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Context window",
        values: {
          pro: "1M",
          max: "1M",
          enterprise: "1M"
        },
      },
      {
        label: "Max output",
        values: {
          pro: "64k",
          max: "64k",
          enterprise: "64k"
        },
      },
    ],
  },
  {
    group: "Account",
    rows: [
      {
        // Pinned to the catalog by `tests/pricing-facts.test.ts`. These read
        // 15/30 for months while the cards said 5/10 — the one number a buyer
        // compares down the page, disagreeing with itself.
        label: "API keys",
        values: {
          pro: "5",
          max: "10",
          enterprise: "100"
        },
      },
      {
        label: "Priority support",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Named contact",
        values: {
          pro: "—",
          max: "—",
          enterprise: "Yes"
        },
      },
    ],
  },
  {
    group: "Payment",
    rows: [
      {
        // Honest, not aspirational: only plans with a `provider_price_id`
        // have a product in the processor, and a "Yes" without one is a
        // checkout button that 500s. Both paid plans carry one (0063);
        // Enterprise is quoted, so it is invoiced rather than charged.
        //
        // Enterprise's cell says so in words. It used to be "—", which the
        // table renders as an empty cell in this group's context and read as
        // "no way to pay" rather than "invoiced".
        label: "Card",
        values: {
          pro: "Yes",
          max: "Yes",
          enterprise: "Invoiced"
        },
      },
      {
        // The route for a buyer whose card will not clear abroad — the
        // reason the manual rail existed. The plan and the amount are agreed
        // in the conversation, and staff activate it by hand, so no plan can
        // promise or refuse it on its own.
        label: "Transfer or invoice",
        values: {
          pro: "By arrangement",
          max: "By arrangement",
          enterprise: "Yes"
        },
      },
      {
        label: "Trial",
        values: {
          pro: TRIAL_LABEL,
          max: TRIAL_LABEL,
          enterprise: "By arrangement"
        },
      },
    ],
  },
];

/**
 * The FAQ under pricing. Competitors all run one, and the trust questions
 * are the ones that close an aggregator sale — answered in the negative,
 * because "we do not mark up" is the only credible form of that claim.
 */
export const PRICING_FAQ: { q: string; a: string }[] = [
  {
    q: "What is a prompt?",
    a: "One message you send to the model. Not a request, not a tool call, not a retry. If you type one question in Claude Code and the agent makes twenty tool calls to answer it, that is one prompt. A retried request is also one prompt — we count the message, not the traffic.",
  },
  {
    q: "Do tool calls or retries cost prompts?",
    a: "No. The counter walks the conversation and counts the messages you wrote, so a tool round trip and a re-sent request both count zero. Your bill follows your work, not our plumbing.",
  },
  {
    q: "Are failed requests billed?",
    a: "No. A timeout, a 429 or a refused request never consumes a prompt.",
  },
  {
    q: "What happens when I run out?",
    a: "Prompts are the only limit. When your month's prompts are spent, every model on the plan pauses until the period ends — there is no separate token or daily ceiling to hit first, and a long tool loop cannot spend your month faster than the messages you actually send. The dashboard shows how many prompts are left and when they reset. An upgrade takes effect immediately.",
  },
  {
    q: "What is the difference between Zaino Pro and Zaino Max?",
    a: "Pro is 500 prompts on Fast, Smart and Frontier, with embeddings and rerank, for 40 DT. Max is 1,000 prompts and adds Fable, the long-horizon agent model, plus more keys, for 70 DT. Everything else — the wire formats, the meter, the invoice — is identical.",
  },
  {
    q: "Why does a Frontier prompt cost the same as a Fast one?",
    a: "Because you bought prompts, not tokens. We absorb the difference between engines: a Frontier message costs us about fifteen times what a Fast one does, so the plans are priced for the heavy end and a Fast-heavy month is comfortable for both of us.",
  },
  {
    q: "Which plan should I pick?",
    a: "Frontier with retrieval, at 500 prompts: Zaino Pro at 40 DT. Every model including Fable, plus more keys: Zaino Max at 70 DT. Contract, invoice and a named contact: Enterprise, which is quoted rather than listed.",
  },
  {
    q: "How do I pay from Tunisia?",
    a: "By card at checkout, in dollars, through Dodo. Prices in dinars are shown alongside the dollar price, and neither is derived from a floating rate. If your card will not clear a foreign charge — common enough in Tunisia that it should not be a hidden problem — write to us on WhatsApp and we will take a transfer and activate the plan by hand.",
  },
  {
    q: "Can I pay by card on every plan?",
    a: "Yes, on Zaino Pro and Zaino Max. Enterprise is invoiced, not charged: a contract sets its price, so there is no button to press. If you need an invoice or a transfer instead of a card, that is a conversation rather than a form.",
  },
  {
    q: "Do you offer annual billing or a company invoice?",
    a: "Monthly is what the product charges today. For a company invoice with your details, or an annual arrangement, write to us — Enterprise exists for exactly that conversation.",
  },
];
