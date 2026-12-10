import { Check } from "lucide-react";

import { PLAN_FACTS } from "@/lib/pricing/facts";

/**
 * The four claims that answer "is this real".
 *
 * ONE SOURCE, TWO SURFACES. These were written inside `PricingProof` and
 * lived only on /pricing. The landing page needs the same four claims — a
 * buyer who has just read five prices is at the exact moment of doubt — so
 * they moved here rather than being copied. Two lists that say the same thing
 * eventually disagree, which is precisely what happened to the plan numbers
 * this file's neighbours exist to prevent.
 *
 * EVERY ITEM IS TRUE OF THIS CODEBASE, and each maps to something a customer
 * can verify:
 *
 *   - "only successful calls are metered"  → lib/jobs/collect-usage.ts writes
 *     a ledger row per success; enforce-prompt-limits reads that ledger.
 *   - "failures never consume quota"       → the same ledger is the only
 *     input to the wall, so a failed call has no row to count.
 *   - "the pool is shared, not per-model"  → tokenPoolFromLimits() SUMS the
 *     map; migration 0039 states the total once.
 *   - "your card is charged by the processor" → lib/billing/dodo.ts creates
 *     a hosted checkout session; the card number is typed at Dodo and never
 *     reaches our servers.
 *   - "your prompt is not stored"          → store_prompts_in_spend_logs off.
 *
 * Deliberately NOT here: uptime percentages, customer counts, and any number
 * that would need a source we do not publish. An unverifiable claim on a
 * pricing page is the first thing a diligent buyer tests.
 */
export const METERING_PROOF: { title: string; body: string }[] = [
  {
    title: "Only successful calls are metered",
    body: "A timeout, a 429 or a refusal writes no ledger row, so it cannot spend your pool.",
  },
  {
    title: "One pool, no per-model ceiling",
    body: "The allowance is a single total. Spend it all on one model without locking the others.",
  },
  {
    title: "Your card is charged by the processor",
    body: "Card details go to Dodo, never to us — we hold a subscription, not a card number.",
  },
  {
    title: "Your prompts are not stored",
    body: "The spend ledger records token counts and cost. Prompt and response bodies are never written.",
  },
];

/** The cheapest entry point, derived so it cannot drift from the ladder. */
export function entryPlan() {
  return [...PLAN_FACTS].sort(
    (a, b) => a.priceTndMillimes - b.priceTndMillimes,
  )[0]!;
}

export function PricingProof() {
  const entry = entryPlan();

  return (
    <section
      aria-labelledby="proof-title"
      className="border-y border-border bg-muted/40"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-14">
          <div>
            <h2
              id="proof-title"
              className="text-balance text-lg font-semibold tracking-tight text-foreground"
            >
              What you are actually buying
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The models are rented. The meter, the quota and the invoice are
              the product — and they are the parts you can check before you
              pay.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Entry is{" "}
              <span className="font-medium tabular-nums text-foreground">
                {entry.name} at {Math.round(entry.priceTndMillimes / 1000)} DT
              </span>{" "}
              a month, and the trial — 3 days, no card — starts the moment you sign up.
            </p>
          </div>

          <ul className="grid min-w-0 gap-x-8 gap-y-6 sm:grid-cols-2">
            {METERING_PROOF.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-background ring-1 ring-border">
                  <Check className="size-3 text-foreground" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-foreground">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
