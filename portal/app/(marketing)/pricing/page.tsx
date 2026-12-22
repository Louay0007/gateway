import type { Metadata } from "next";
import Link from "next/link";

import SiteNav from "@/components/marketing/site-nav";
import { breadcrumbJsonLd, jsonLdScript } from "@/lib/seo/json-ld";
import ZainoFooter from "@/components/marketing/zaino-footer";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { whatsappPlanLink } from "@/lib/whatsapp";
import { PricingFaq } from "@/components/marketing/pricing-faq";
import { PricingProof } from "@/components/marketing/pricing-proof";
import { PLAN_FACTS, TRIAL_LABEL, planPromo, CHAT_DAILY_FREE } from "@/lib/pricing/facts";
import { tndPrice } from "@/lib/dashboard/format";

export const metadata: Metadata = {
  title: "Pricing",
  // "Prompts", not "tokens": the page sells prompts and the FAQ states that
  // tokens never withhold a model. Promising a token pool in the search result
  // and denying it in the body is the kind of drift this page's neighbours
  // exist to prevent.
  description:
    "A free tier plus three paid plans priced in Tunisian dinars. Free chats 30 messages a day, no card; paid plans add unlimited chat and API prompts. 3-day trial, no card, paid plans arranged on WhatsApp.",
  alternates: { canonical: "/pricing" },
};

/**
 * /pricing — the last screen before someone pays.
 *
 * WHAT THIS PASS CHANGED, and the measurements behind each change.
 *
 *   ONE CONTENT MEASURE. The page had four: prose at 625px, the proof strip at
 *   1152, and the cards and both tables at 1376. Nothing lined up, so the eye
 *   had no left edge to track down the page. Every region now shares
 *   `SHELL` — one max-width and one gutter — and prose is capped at a readable
 *   measure *inside* it rather than the shell being sized to prose.
 *
 *   A PRICE IN THE FIRST VIEWPORT. The old header was a 200-word paragraph and
 *   a button: a buyer had to scroll past all of it to see a number. The hero
 *   now carries the three prices as one quiet row, because on a pricing page
 *   the price is the headline and the paragraph is the footnote.
 *
 *   PADDING NOW ACTUALLY VARIES. The docblock used to claim this while the
 *   page measured 80/80 for both body sections. The rhythm is real now: the
 *   offer breathes (80), the proof band is tighter (56) because it is a
 *   reference not a pitch, the FAQ is tighter again (72) because it is lookup,
 *   and the closing is a strip (48).
 *
 *   THE ROUNDTRIP IS GONE. The hero paragraph and the card band's blurb were
 *   the same sentence, verbatim, ninety pixels apart. The band's blurb is
 *   replaced with the one fact the hero does not carry.
 *
 * `force-dynamic`: `currentUser()` decides whether a card's CTA says "Start
 * with" or "Switch to".
 */
export const dynamic = "force-dynamic";

/**
 * The one horizontal measure for this page.
 *
 * `max-w-6xl` is what the proof strip already used, and it is the widest
 * measure that keeps a three-up card row from stretching each card past a
 * comfortable reading width. Every section imports it so a new one cannot
 * invent a fifth lane.
 */
const SHELL = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

export default async function PricingPage() {
  // The three figures the hero shows. Derived from the catalog so the anchor
  // cannot disagree with the cards below it — the failure this repo has
  // shipped before (five prices on one page, two of them stale).
  const anchor = PLAN_FACTS.map((plan) => {
    const promo = planPromo(plan);
    return {
      code: plan.code,
      name: plan.name,
      price:
        plan.priceTndMillimes > 0
          ? tndPrice(promo?.priceMillimes ?? plan.priceTndMillimes)
          : "Let's talk",
      period: plan.priceTndMillimes > 0 ? "/mo" : "",
    };
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Pricing", path: "/pricing" },
          ]),
        ) }}
      />
      <SiteNav active="Pricing" />
      <main className="pt-16">
        {/*
          The header is the only band with a tint, and it is a FLAT one.

          It used to carry a 12%-opacity radial gradient. On a page whose job
          is to look like an invoice, a decorative glow above the numbers reads
          as a marketing page rather than a price list, so the gradient is
          replaced by a plain `bg-muted/40` band: the same idea (this is the
          masthead) with none of the theatre.
        */}
        <header className="border-b border-border bg-muted/40">
          <div className={SHELL}>
            <div className="py-16 sm:py-20">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Pricing
              </p>
              <h1 className="mt-4 max-w-2xl text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-foreground sm:text-5xl">
                Start free, pay monthly in dinars.
              </h1>
              <p className="mt-5 max-w-[58ch] text-[15px] leading-relaxed text-muted-foreground">
                Chat free for {CHAT_DAILY_FREE} messages a day, no card. Paid
                plans add unlimited chat and a monthly API allowance — you buy
                prompts for the API, not tokens. Message us on WhatsApp and we
                activate your plan by hand.
              </p>

              {/*
                THE PRICE ANCHOR. A Free chip then the three figures, one row,
                no cards — the answer to "how much" before the reader has
                scrolled. It is quiet on purpose: the cards below are where a
                plan is chosen, and a second set of loud numbers here would
                compete with them. Free leads because it is the price most
                visitors will pay.
              */}
              <ul className="mt-9 flex flex-wrap items-baseline gap-x-8 gap-y-4">
                <li className="flex items-baseline gap-2">
                  <span className="text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                    Free
                  </span>
                  <span className="text-xl font-semibold tracking-[-0.02em] tabular-nums text-foreground">
                    {CHAT_DAILY_FREE}/day
                  </span>
                </li>
                {anchor.map((a) => (
                  <li key={a.code} className="flex items-baseline gap-2">
                    <span className="text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                      {a.name.replace("Zaino ", "")}
                    </span>
                    <span className="text-xl font-semibold tracking-[-0.02em] tabular-nums text-foreground">
                      {a.price}
                    </span>
                    {a.period ? (
                      <span className="text-[13px] text-muted-foreground">{a.period}</span>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  href="/sign-up"
                  className="inline-flex h-11 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90"
                >
                  Start the {TRIAL_LABEL.replace(", no card", "")}
                </Link>
                <a
                  href={whatsappPlanLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center rounded-full border border-border bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Buy a plan on WhatsApp
                </a>
                <Link
                  href="/playground"
                  className="group inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  Try a prompt first
                  <span className="text-muted-foreground transition-transform group-hover:translate-x-0.5">
                    →
                  </span>
                </Link>
                <span className="text-[13px] text-muted-foreground">
                  No card for the trial · Cancel in the dashboard
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* THE OFFER — the widest breathing room on the page, because this is
            the decision itself. */}
        <section className="py-16 sm:py-20">
          <div className={SHELL}>
            <PricingPlans />
          </div>
        </section>

        <PricingProof />

        {/* LOOKUP, not pitch: tighter again. */}
        <section className="py-16 sm:py-20">
          <div className={SHELL}>
            <PricingFaq />
          </div>
        </section>

        <section className="border-t border-border bg-muted/40 py-12">
          <div className={SHELL}>
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="max-w-md">
                <p className="text-base font-semibold tracking-tight text-foreground">
                  Still deciding?
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Three days, no card. It is the cheapest way to find out
                  whether the gateway fits how you work.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-sm">
                <Link
                  href="/sign-up"
                  className="inline-flex h-10 items-center rounded-full bg-foreground px-5 font-medium text-background transition-opacity hover:opacity-90"
                >
                  Start the trial
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex h-10 items-center rounded-full border border-border bg-background px-5 font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Ask a question
                </Link>
                <a
                  href={whatsappPlanLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center rounded-full bg-foreground px-5 font-medium text-background transition-opacity hover:opacity-90"
                >
                  Message us on WhatsApp
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <ZainoFooter />
    </>
  );
}
