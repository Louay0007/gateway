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
import {
  PLAN_FACTS_FR,
  FREE_TIER_FR,
  FREE_LABEL_FR,
  RATES_FR,
  COMPARISON_FR,
  PRICING_FAQ_FR,
} from './facts.fr';

/** The phrase the pricing surfaces print under a paid plan. */
export const FREE_LABEL = "Free plan first, no card";

/**
 * The free tier's daily chat allowance, in messages.
 *
 * The published number. It is ALSO the runtime cap's twin: migration 0066
 * writes `plans.chat_daily_limit = 30` and `tests/free-tier-plan.test.ts`
 * fails if the two ever disagree. The enforcement reads the database row
 * (`lib/chat/daily-quota.ts`), not this constant — but a page must never
 * quote a number the wall does not keep, so they are pinned together.
 */
export { CHAT_DAILY_FREE } from "./constants";
import { CHAT_DAILY_FREE } from "./constants";

/** Every plan a customer can buy. The hidden trial plan is not one. */
export const PLAN_CODES = ["pro", "max", "unlimited", "enterprise"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/**
 * A plan CONTEXT: the three sellable tiers, the hidden trial, and free.
 *
 * `PLAN_CODES` stays "what can be bought" — free is not bought, it is the
 * default state of an account with no card. But the type that describes a
 * plan's FORBIDDEN facts (`PlanFacts.code`) must admit `free`, because the
 * pricing page and the runtime both talk about it. Widening here and
 * narrowing where a sellable is assumed is deliberate: every such site
 * becomes a compile error to revisit, which is the point.
 */
export type PlanContext = PlanCode | "free";

export interface PlanFacts {
  code: PlanContext;
  name: string;
  /** One line: who this is for. Competitors all do this; it converts. */
  forWhom: string;
  priceUsdCents: number;
  priceTndMillimes: number;
  /**
   * The TOP of a price band, when the plan is charged as a range rather
   * than a single number. Only Unlimited carries one: $80–$130 a month
   * (200–325 DT at the 2.5 DT/$ the Pro card uses). `priceUsdCents` /
   * `priceTndMillimes` hold the ENTRY of the band — the price the database
   * row stores (0078) — and these two hold the other end, so the card can
   * print the whole band instead of inventing a single price.
   */
  priceUsdMaxCents?: number;
  priceTndMaxMillimes?: number;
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
    prompts: 1000,
    poolLabel: "1,000 prompts",
    // fast + smart + frontier. No fable: that is what Max sells, and it is the
    // only thing that separates the two tiers.
    models: ["fast", "smart", "frontier"],
    maxKeys: 5,
    headline: "Fast, Smart and Frontier — 1,000 prompts",
  },
  {
    code: "max",
    name: "Zaino Max",
    forWhom: "For agents and long sessions that need every model, including Fable.",
    priceUsdCents: 2900,
    priceTndMillimes: 70000,
    prompts: 2000,
    poolLabel: "2,000 prompts",
    models: ["fast", "smart", "frontier", "fable"],
    maxKeys: 10,
    headline: "All four models — 2,000 prompts",
  },
  {
    code: "unlimited",
    name: "Zaino Unlimited",
    forWhom: "For heavy daily use — agents, long sessions and teams that run out of prompts before the month does.",
    priceUsdCents: 8000,
    priceTndMillimes: 200000,
    priceUsdMaxCents: 13000,
    priceTndMaxMillimes: 325000,
    // No published number, and not "custom": the allowance is the absence of
    // one. `prompt_limits = '{}'` in 0078 means the wall never engages, so
    // the card prints "Unlimited prompts" and the CTA is a purchase, not
    // a conversation.
    prompts: null,
    poolLabel: "Unlimited prompts",
    models: ["fast", "smart", "frontier", "fable"],
    maxKeys: 25,
    headline: "Unlimited prompts — all four models",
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
    models: ["fast", "smart", "frontier", "fable"],
    maxKeys: 100,
    headline: "Custom volume, on a contract",
  },
];

/**
 * The free tier — the account every visitor has before they pay.
 *
 * NOT in `PLAN_FACTS` or `PLAN_CODES`: those enumerate what is SOLD, and this
 * is what you GET for nothing. It carries the same `PlanFacts` shape so the
 * pricing card can render it with the paid three, plus the daily number the
 * others do not have.
 *
 * `models` is fast + smart only: the frontier and long-horizon tiers are what
 * Pro and Max sell, and 30 free Frontier messages a day would cost roughly
 * fifteen times the free tier's budget.
 */
export const FREE_TIER: PlanFacts & { dailyMessages: number } = {
  code: "free",
  name: "Free",
  forWhom: "To try the chat before you pay.",
  priceUsdCents: 0,
  priceTndMillimes: 0,
  prompts: 0,
  poolLabel: `${CHAT_DAILY_FREE} messages a day`,
  models: ["fast", "smart"],
  // No API keys on free: the fixed monthly prompt ladder is a paid feature,
  // and a key with no API allowance would be a dead credential.
  maxKeys: 0,
  headline: `${CHAT_DAILY_FREE} messages a day, no card`,
  dailyMessages: CHAT_DAILY_FREE,
};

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
 * These are the RETAIL rates the shop window quotes, never the operator's
 * cost. The cost basis is UNPROVEN: no upstream invoice exists, and several
 * mutually exclusive figures circulate (see
 * `Zaino-Drive/02-FINANCE/02-COSTS/Cost-Basis.md` and
 * `The-Contradictions.md` #2). Do not derive a margin from this table, and do
 * not "fix" it from a supplier invoice either — the table is the published
 * price, the invoice is a separate fact.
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
  rows: { label: string; values: Record<PlanCode, string>; free?: string }[];
}[] = [
  {
    group: "Usage",
    rows: [
      {
        label: "Chat",
        values: { pro: "Unlimited", max: "Unlimited", unlimited: "Unlimited", enterprise: "Unlimited" },
        free: `${CHAT_DAILY_FREE} a day`,
      },
      {
        // The monthly prompts meter the API only, so the label says so: a
        // paid customer's chat never touches this number.
        label: "API prompts per month",
        values: {
          pro: "1,000",
          max: "2,000",
          unlimited: "Unlimited",
          enterprise: "Custom"
        },
        free: "—",
      },
      {
        label: "One prompt is",
        values: {
          pro: "1 message",
          max: "1 message",
          unlimited: "1 message",
          enterprise: "1 message"
        },
        free: "—",
      },
      {
        label: "Counts tool calls and retries",
        values: {
          pro: "No",
          max: "No",
          unlimited: "No",
          enterprise: "No"
        },
        free: "—",
      },
      {
        label: "Reset",
        values: {
          pro: "Monthly",
          max: "Monthly",
          unlimited: "Monthly",
          enterprise: "Monthly"
        },
        free: "Daily, midnight",
      },
      {
        label: "Failed requests billed",
        values: {
          pro: "Never",
          max: "Never",
          unlimited: "Never",
          enterprise: "Never"
        },
        free: "Never",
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
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Smart",
        values: {
          pro: "Yes",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Frontier",
        values: {
          pro: "Yes",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Fable",
        values: {
          pro: "—",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Embeddings",
        values: {
          pro: "Yes",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Rerank",
        values: {
          pro: "Yes",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Context window",
        values: {
          pro: "1M",
          max: "1M",
          unlimited: "1M",
          enterprise: "1M"
        },
      },
      {
        label: "Max output",
        values: {
          pro: "64k",
          max: "64k",
          unlimited: "64k",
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
          unlimited: "25",
          enterprise: "100"
        },
        free: "—",
      },
      {
        label: "Priority support",
        values: {
          pro: "Yes",
          max: "Yes",
          unlimited: "Yes",
          enterprise: "Yes"
        },
      },
      {
        label: "Named contact",
        values: {
          pro: "—",
          max: "—",
          unlimited: "—",
          enterprise: "Yes"
        },
      },
    ],
  },
  {
    group: "Payment",
    rows: [
      {
        // Every paid plan is arranged over WhatsApp after the deletion of the
        // card and manual rails.
        label: "Payment",
        values: {
          pro: "WhatsApp",
          max: "WhatsApp",
          unlimited: "WhatsApp",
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
          unlimited: "By arrangement",
          enterprise: "Yes"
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
    q: "Is there a free plan?",
    a: `Yes. Every account can chat ${CHAT_DAILY_FREE} messages a day on the Fast and Smart models, with no card. There are no API keys on the free tier and no access to the Frontier or Fable models — those are what the paid plans add. Your ${CHAT_DAILY_FREE} messages reset at midnight, Tunis time.`,
  },
  {
    q: "Can I chat as much as I want on a paid plan?",
    a: "Yes. On Pro, Max, Unlimited and Enterprise the chat is unlimited — the number of messages you send is not metered. The fixed prompts-per-month allowance counts API usage only: the calls you make with an API key from Claude Code, VS Code, or the SDKs. So you can never lose chat because you spent your API prompts, and you can never lose the API because you chatted a lot.",
  },
  {
    q: "What is a prompt?",
    a: "On the API, one prompt is one message you send to the model — not a request, not a tool call, not a retry. If you type one question in Claude Code and the agent makes twenty tool calls to answer it, that is one prompt. A retried request is also one prompt: we count the message, not the traffic. Chat messages are not counted against this allowance at all.",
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
    a: `Two meters, two answers. When your month's API prompts are spent, the API pauses until the period resets — but chat keeps working, because chat is unlimited on a paid plan. On the free tier, when today's ${CHAT_DAILY_FREE} messages are spent, chat pauses until midnight Tunis time. Either way, an upgrade takes effect immediately, and the dashboard shows what is left and when it resets.`,
  },
  {
    q: "Can I buy extra prompts without waiting for the next month?",
    a: "Yes — pay as you go. Message us on WhatsApp and buy a pack of 100, 250, 500 or 1,000 extra prompts. Packs cost more per prompt than the subscription (6 DT for 100, 13 DT for 250, 24 DT for 500, 44 DT for 1,000), and they last until the end of your current period. The subscription stays the better deal for a full month; a pack is for the month that ran out early.",
  },
  {
    q: "What is the difference between Zaino Pro, Max and Unlimited?",
    a: "Pro is 1,000 prompts on Fast, Smart and Frontier for 40 DT. Max is 2,000 prompts and adds Fable, the long-horizon agent model, plus more keys, for 70 DT. Unlimited removes the monthly cap entirely — every model, 25 keys, $80–$130 a month (200–325 DT). Everything else — the wire formats, the meter, the invoice — is identical.",
  },
  {
    q: "Why does a Frontier prompt cost the same as a Fast one?",
    a: "Because you bought prompts, not tokens. We absorb the difference between engines: a Frontier message costs us about fifteen times what a Fast one does, so the plans are priced for the heavy end and a Fast-heavy month is comfortable for both of us.",
  },
  {
    q: "Which plan should I pick?",
    a: "Frontier with retrieval, at 1,000 prompts: Zaino Pro at 40 DT. Every model including Fable, plus more keys: Zaino Max at 70 DT. No monthly cap at all: Zaino Unlimited at $80–$130 a month. Contract, invoice and a named contact: Enterprise, which is quoted rather than listed.",
  },
  {
    q: "How do I pay from Tunisia?",
    a: "Write to us on WhatsApp and we will agree the plan and take the payment, then activate it by hand. Prices in dinars are shown alongside the dollar price, and neither is derived from a floating rate.",
  },
  {
    q: "How do I pay for a plan?",
    a: "Message us on WhatsApp and we will agree the plan, take the payment and activate it by hand. Enterprise is invoiced on a contract.",
  },
  {
    q: "Do you offer annual billing or a company invoice?",
    a: "Monthly is what the product charges today. For a company invoice with your details, or an annual arrangement, write to us — Enterprise exists for exactly that conversation.",
  },
];

/** Locale-aware pricing copy. Numbers/codes are shared; only prose differs. */
export function pricingFor(locale: 'en' | 'fr') {
  if (locale === 'fr') {
    return {
      PLAN_FACTS: PLAN_FACTS_FR,
      FREE_TIER: FREE_TIER_FR,
      FREE_LABEL: FREE_LABEL_FR,
      RATES: RATES_FR,
      COMPARISON: COMPARISON_FR,
      PRICING_FAQ: PRICING_FAQ_FR,
    };
  }
  return {
    PLAN_FACTS,
    FREE_TIER,
    FREE_LABEL,
    RATES,
    COMPARISON,
    PRICING_FAQ,
  };
}
