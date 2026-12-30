"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowRight, Check, Minus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { tndPrice, usdPrice } from "@/lib/dashboard/format";
import { planPromo } from "@/lib/pricing/facts";
import { whatsappPlanLink } from "@/lib/whatsapp";
import {
  FEATURED_PLAN,
  PLAN_CODES,
  type PlanCode,
  type PlanFacts,
  pricingFor,
} from "@/lib/pricing/facts";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * PricingPlans — the five-tier ladder, composed as two bands.
 *
 * WHAT WAS WRONG WITH THE PREVIOUS VERSION
 *
 * It lay all five tiers in one row inside a 1024px container, which gave each
 * card 176px and a two-word-per-line description: "For one / developer / who
 * wants the / strong models". Measured, not guessed. The page was also four
 * sections of identical 64px padding, so the price cards, the comparison
 * table, the rates and the FAQ all arrived with the same weight and the eye
 * had no reason to stop anywhere.
 *
 * THE STRUCTURE NOW
 *
 *   1. Two bands, because the ladder has two audiences and the price
 *      difference between them is 2×. "For one person" (Solo, Starter, Pro)
 *      and "For a team on one invoice" (Team, Business). A buyer finds their
 *      row and ignores the other half — which is the whole job of a tiered
 *      page. Three-then-two also lays out honestly at every width instead of
 *      orphaning the fifth card on its own line.
 *   2. A sticky price rail. The single hardest moment on a pricing page is
 *      the comparison table: the reader scrolls into it, loses the price, and
 *      has to scroll back. `PriceRail` pins price-per-dinar above the table at
 *      ≥xl so the numbers stay in view while the differences are read.
 *   3. Rhythm that changes. Bands breathe (mt-16/24), cards are tight inside,
 *      and the table and rates get their own quieter register so they read as
 *      reference rather than as more pitch.
 *
 * WHAT DELIBERATELY DID NOT CHANGE
 *
 * Every number, model list, key count and per-dinar ratio comes from
 * lib/pricing/facts.ts, which tests/pricing-facts.test.ts checks against the
 * shipping migrations. This file composes those facts; it does not restate
 * them. Card order is PLAN_FACTS order, which is price order.
 */

/**
 * ONE band, three cards.
 *
 * It was two bands while the ladder was five tiers. With three it is a single
 * row: splitting Enterprise into its own band left the page with two unequal
 * cards and a lonely third, and every gap read as a mistake rather than as
 * hierarchy. Enterprise sits beside the others because the buyer comparing
 * them is the right reader — the card says "Let's talk" where a price would
 * be, which is the comparison answered rather than avoided.
 */
const BANDS: { id: string; titleKey: string; blurbKey: string; codes: PlanCode[] }[] = [
  {
    id: "all",
    titleKey: "pricing.plans.band.title",
    // NOT the hero paragraph again. That sentence sat here and in the header,
    // ninety pixels apart, word for word. This one answers the question the
    // hero raises but does not settle: what actually separates the tiers.
    blurbKey: "pricing.plans.band.blurb",
    codes: ["pro", "max", "unlimited", "enterprise"],
  },
];

const planFor = (plans: PlanFacts[], code: PlanCode) => plans.find((p) => p.code === code)!;

/**
 * The sale banner, above the cards.
 *
 * ONE place says "20% off, until 31 December"; the cards carry the numbers.
 * Repeating the percentage on every card makes a promotion look like a
 * clearance, and a single banner is also the only element that can stop
 * rendering when the window closes.
 */
function SaleBanner({ plans }: { plans: PlanFacts[] }) {
  const t = useT();
  const live = planPromo(plans.find((p) => p.code === 'pro')!);
  if (!live) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-foreground/15 bg-foreground/[0.04] px-5 py-3.5">
      <span className="rounded-full bg-foreground px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-background uppercase">
        {t("pricing.plans.sale.badge")}
      </span>
      <p className="text-sm text-foreground">
        <strong className="font-semibold">{t("pricing.plans.sale.strong", { percent: String(live.percentOff) })}</strong>{" "}
        <span className="text-muted-foreground">
          {t("pricing.plans.sale.body")}
        </span>
      </p>
    </div>
  );
}

export function PricingPlans() {
  const locale = useLocale();
  const { PLAN_FACTS: plans, FREE_TIER: free, FREE_LABEL: freeLabel, RATES: rates, COMPARISON: comparison } = pricingFor(locale);
  return (
    // One band now, not two: the old 64/80px gutter was sized for two
    // stacked audiences and reads as a hole when there is only one.
    <div className="grid min-w-0 gap-10 sm:gap-12">
      <SaleBanner plans={plans} />
      <FreeStrip free={free} />
      {BANDS.map((band) => (
        <Band key={band.id} band={band} plans={plans} freeLabel={freeLabel} />
      ))}

      <Comparison comparison={comparison} plans={plans} />

      <Rates rates={rates} />
    </div>
  );
}

/* ── 1. A band of tiers ────────────────────────────────────────────────── */

/**
 * The free tier, as a single quiet strip above the paid cards.
 *
 * NOT a fourth card in the three-up grid: free is what you have BEFORE you
 * buy, and giving it equal weight beside Pro/Max/Enterprise would read as a
 * fourth purchasable plan. A strip states the offer (30 messages a day, no
 * card) and points at sign-up, then the three cards below are the decision.
 *
 * Every number comes from `FREE_TIER`, which is pinned to the migration, so
 * the strip cannot promise a quota the wall does not enforce.
 */
function FreeStrip({ free }: { free: PlanFacts & { dailyMessages: number } }) {
  const t = useT();
  return (
    <section
      aria-labelledby="free-tier-title"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-muted/40 p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
          <span className="rounded-full bg-background px-2 py-0.5 text-[10px] tracking-[0.08em] text-muted-foreground uppercase ring-1 ring-border">
            {t("pricing.plans.free.badge")}
          </span>
          <span id="free-tier-title">{free.headline}</span>
        </p>
        <p className="mt-1.5 max-w-[60ch] text-[13.5px] leading-relaxed text-muted-foreground">
          {t("pricing.plans.free.body", {
            days: String(free.dailyMessages),
            models: t("pricing.plans.free.models"),
          })}
        </p>
      </div>
      <Button
        nativeButton={false}
        render={<Link href="/sign-up" />}
        variant="outline"
        className="shrink-0 gap-1.5 rounded-full"
      >
        {t("pricing.plans.free.cta")}
        <ArrowRight className="size-4" aria-hidden />
      </Button>
    </section>
  );
}

function Band({
  band,
  plans,
  freeLabel,
}: {
  band: (typeof BANDS)[number];
  plans: PlanFacts[];
  freeLabel: string;
}) {
  const t = useT();
  // Every band fills the row. The page no longer caps at 6xl, so a fixed
  // three-up would leave the cards in a narrow strip with a dead gutter to
  // their right — the exact thing this change is fixing.
  //
  // A single card (Enterprise) is deliberately NOT stretched edge to edge: at
  // that width the description becomes one long line and the card reads as a
  // banner rather than an offer. It takes two thirds and leaves the remaining
  // third as air, which also keeps it from looking like the cheapest option.
  const cols =
    band.codes.length === 1
      ? "sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
      : band.codes.length === 2
        ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]"
        : band.codes.length === 4
          ? "sm:grid-cols-2 xl:grid-cols-4"
          : "sm:grid-cols-2 lg:grid-cols-3";

  return (
    <section aria-labelledby={`band-${band.id}`} className="min-w-0">
      <header className="max-w-2xl">
        <h2
          id={`band-${band.id}`}
          className="text-balance text-xl font-semibold tracking-tight text-foreground"
        >
          {t(band.titleKey)}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t(band.blurbKey)}
        </p>
      </header>

      <div className={cn("mt-8 grid min-w-0 gap-5", cols)}>
        {band.codes.map((code) => (
          <PlanCard key={code} plan={planFor(plans, code)} freeLabel={freeLabel} />
        ))}
        {/* A one-card band reserves its trailing column so the card keeps the
            two-thirds measure the grid asked for. */}
        {band.codes.length === 1 ? <div aria-hidden className="hidden sm:block" /> : null}
      </div>
    </section>
  );
}

function PlanCard({ plan, freeLabel }: { plan: PlanFacts; freeLabel: string }) {
  const t = useT();
  const featured = plan.code === FEATURED_PLAN;
  // Null outside the sale window, so the card renders the list price and no
  // strikethrough — one branch, no date check scattered through the markup.
  const promo = planPromo(plan);

  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col rounded-2xl p-6",
        // THE FEATURED CARD IS THE LIGHT, RAISED ONE. `--card` and
        // `--background` are BOTH oklch(1 0 0) in light mode (verified in
        // globals.css), so a card painted `bg-card` on this page is white on
        // white and separated only by its border — which is why the first
        // attempt at this inverted the hierarchy and made the plain cards look
        // heavier. The scale now comes from three real levers at once:
        //
        //   plain     a tinted, recessed surface  (muted/50)
        //   featured  white, lifted, dark ring, and the badge
        //
        // In dark mode `--muted` is 0.269 against a 0.205 `--card`, so the
        // plain cards sit slightly ABOVE the page there and the featured one
        // takes the ring and shadow — the same reading, mirrored. No `dark:`
        // pair is needed because both tokens already disagree in both themes.
        featured
          ? "bg-card ring-1 ring-foreground/20"
          : "bg-muted/50 ring-1 ring-border/70",
      )}
      style={
        featured
          ? {
              // Offset and blurred, never a zero-offset halo: the lift must
              // read as a card above the row, not as a glow around it.
              boxShadow:
                "0 1px 0 0 color-mix(in oklab, var(--foreground) 6%, transparent), 0 20px 44px -26px color-mix(in oklab, var(--foreground) 45%, transparent)",
            }
          : undefined
      }
    >
      {featured ? (
        <span className="absolute -top-2.5 left-6 rounded-full bg-foreground px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-background uppercase">
          {t("pricing.plans.featured")}
        </span>
      ) : null}

      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] font-semibold tracking-tight text-foreground">
          {plan.name}
        </h3>
      </div>

      <p className="mt-2 min-h-[2.5rem] text-[13px] leading-relaxed text-muted-foreground">
        {plan.forWhom}
      </p>

      {/* The price is the one element allowed to shout. Two currencies, two
          weights, one interval — the dinar figure is the ask, the dollar is
          the reference, so they must not share an optical size. */}
      {/* Enterprise has no published price — it is a contract. Printing "0 DT"
          or hiding the block would both be wrong, so the slot carries the
          words the buyer needs instead of a number we would have to invent. */}
      {plan.priceTndMaxMillimes ? (
        <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[2rem] leading-none font-semibold tracking-[-0.03em] tabular-nums text-foreground">
            {tndPrice(promo?.priceMillimes ?? plan.priceTndMillimes)}
            {" – "}
            {tndPrice(
              promo
                ? planPromo({ ...plan, priceTndMillimes: plan.priceTndMaxMillimes })?.priceMillimes ??
                    plan.priceTndMaxMillimes
                : plan.priceTndMaxMillimes,
            )}
          </span>
          <span className="text-sm font-medium text-muted-foreground">{t("pricing.plans.perMonth")}</span>
          <span className="w-full text-[13px] tabular-nums text-muted-foreground">
            {t("pricing.plans.usdRange", {
              from: usdPrice(plan.priceUsdCents),
              to: usdPrice(plan.priceUsdMaxCents ?? plan.priceUsdCents),
            })}
          </span>
        </p>
      ) : plan.priceTndMillimes > 0 ? (
        <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[2rem] leading-none font-semibold tracking-[-0.03em] tabular-nums text-foreground">
            {tndPrice(promo?.priceMillimes ?? plan.priceTndMillimes)}
          </span>
          <span className="text-sm font-medium text-muted-foreground">{t("pricing.plans.perMonth")}</span>
          {/* The list price stays visible, struck through: a sale a buyer
              cannot verify is a sale they do not believe. The dollar figure is
              the card-rail reference and is NOT discounted here — the dinar
              price is the ask, and 20% of a converted dollar number is a
              different amount. */}
          {promo ? (
            <span className="text-sm tabular-nums text-muted-foreground line-through">
              {tndPrice(plan.priceTndMillimes)}
            </span>
          ) : null}
          <span className="w-full text-[13px] tabular-nums text-muted-foreground">
            {promo
              ? t("pricing.plans.promoLine", { percent: String(promo.percentOff), usd: usdPrice(plan.priceUsdCents) })
              : t("pricing.plans.usdLine", { usd: usdPrice(plan.priceUsdCents) })}
          </span>
        </p>
      ) : (
        <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[2rem] leading-none font-semibold tracking-[-0.03em] text-foreground">
            {t("pricing.plans.talk")}
          </span>
          <span className="w-full text-[13px] text-muted-foreground">
            {t("pricing.plans.talkSub")}
          </span>
        </p>
      )}

      <div className="my-5 h-px bg-border" />

      <ul className="grid gap-2.5 text-[13.5px] leading-relaxed">
        <Li>
          <strong className="font-medium text-foreground">
            {plan.poolLabel}
          </strong>{" "}
          {plan.priceTndMaxMillimes
            ? t("pricing.plans.noCap")
            : plan.prompts === null
              ? t("pricing.plans.allowance")
              : t("pricing.plans.perMonthWord")}
          {plan.priceTndMaxMillimes ? "" : t("pricing.plans.onePrompt")}
        </Li>
        <Li>
          {t("pricing.plans.spendableOn")}{" "}
          <strong className="font-medium text-foreground">
            {plan.models.join(", ")}
          </strong>
        </Li>
        <Li>{t("pricing.plans.apiKeys", { count: String(plan.maxKeys) })}</Li>
        <Li>{t("pricing.plans.context")}</Li>
      </ul>

      <div className="mt-auto pt-6">
        <Button
          size="lg"
          nativeButton={false}
          render={
            <a
              href={whatsappPlanLink(plan.name)}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
          className={cn(
            "w-full justify-between rounded-xl",
            featured ? "" : "border-border",
          )}
          variant={featured ? "default" : "outline"}
        >
          {plan.priceTndMillimes > 0
            ? t("pricing.plans.buyCta", { name: plan.name })
            : t("pricing.plans.talkCta", { name: plan.name })}
          <ArrowRight />
        </Button>
        <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
          {plan.priceTndMillimes > 0 ? freeLabel : t("pricing.plans.replyDay")}
        </p>
      </div>
    </article>
  );
}

/* ── 2. Comparison ─────────────────────────────────────────────────────── */

/**
 * The table, with a sticky price rail beside it at ≥xl.
 *
 * `min-w-0` on every grid child is load-bearing: a grid item's default
 * `min-width: auto` refuses to shrink below its widest content, so an
 * `overflow-x-auto` table inside one sets the COLUMN width instead of
 * scrolling, and pushes the whole page sideways on a phone.
 */
function Comparison({ comparison, plans }: { comparison: typeof import("@/lib/pricing/facts").COMPARISON; plans: PlanFacts[] }) {
  const t = useT();
  return (
    <section aria-labelledby="compare-title" className="min-w-0">
      <div className="max-w-2xl">
        <h2
          id="compare-title"
          className="text-balance text-xl font-semibold tracking-tight text-foreground"
        >
          {t("pricing.compare.title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("pricing.compare.lede")}
        </p>
        {/* The scroll hint is attached to the SCROLLER, not to the section, so
            it only appears at widths where the table genuinely overflows.
            It previously sat in the header at `xl:` — where the table fits
            and nothing scrolls — which is a hint that lies to exactly the
            reader who has the most room. */}
      </div>

      <div className="mt-8 min-w-0 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/60">
              <th
                scope="col"
                className="sticky left-0 z-20 bg-muted px-4 py-3 text-left text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase backdrop-blur"
              >
                <span className="sr-only">{t("pricing.compare.feature")}</span>
              </th>
              {/* The free column, first and visually quieter: it is the
                  entry point, not a tier. Present because a rate a user can
                  hit must be findable in advance. */}
              <th
                scope="col"
                className="px-4 py-3 text-left font-medium text-foreground/80"
              >
                <span className="block text-[13px]">{t("pricing.compare.free")}</span>
                <span className="mt-0.5 block text-[11px] font-normal tabular-nums text-muted-foreground">
                  {t("pricing.compare.free")}
                </span>
              </th>
              {plans.map((plan) => (
                <th
                  key={plan.code}
                  scope="col"
                  className={cn(
                    "px-4 py-3 text-left font-medium",
                    plan.code === FEATURED_PLAN
                      ? "text-foreground"
                      : "text-foreground/80",
                  )}
                >
                  <span className="block text-[13px]">{plan.name}</span>
                  <span className="mt-0.5 block text-[11px] font-normal tabular-nums text-muted-foreground">
                    {/* The header must agree with the card above it. Printing
                        the list price during a sale makes the table look like
                        a different offer, and printing "0 DT" for a plan that
                        is quoted invents a number. */}
                    {plan.priceTndMillimes > 0 ? (
                      <>
                        {tndPrice(planPromo(plan)?.priceMillimes ?? plan.priceTndMillimes)}
                        {planPromo(plan) ? (
                          <span className="ml-1 line-through opacity-60">
                            {tndPrice(plan.priceTndMillimes)}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      t("pricing.compare.talk")
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {comparison.map((group) => (
              <React.Fragment key={group.group}>
                {/* The group row is a caption, not a cell: no hover, no
                    border, and it spans the full width so the eye reads it
                    as a divider between answer blocks. */}
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={PLAN_CODES.length + 2}
                    className="border-y border-border bg-background px-4 pt-6 pb-2.5 text-left text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase"
                  >
                    {group.group}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr
                    key={row.label}
                    className="group/row border-b border-border/60 transition-colors last:border-0 hover:bg-muted/30"
                  >
                    <th
                      scope="row"
                      /* `bg-background`, matching the table's own surface.
                         It was `bg-card`, which is a LIGHTER token in dark mode,
                         so the pinned label column rendered as a pale strip
                         down the table's left edge at every width. A sticky
                         cell must paint the surface it sits on, not a related
                         one. `group-hover/row:bg-muted` then keeps the row
                         highlight travelling through the pinned cell. */
                      className="sticky left-0 z-10 bg-background px-4 py-3 text-left text-[13px] font-normal text-muted-foreground transition-colors group-hover/row:bg-muted"
                    >
                      {row.label}
                    </th>
                    <Cell value={row.free ?? "—"} t={t} />
                    {PLAN_CODES.map((code) => (
                      <Cell key={code} value={row.values[code]} t={t} />
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* NO "tokens per dinar" RAIL HERE, and that is a deliberate reversal.

          The first version of this layout pinned a per-dinar ranking beside
          the table. Computed from the real ladder it reads: Solo 897,
          Starter 1000, Pro 556, Team 600, Business 800 — i.e. it would have
          published, in the most prominent position on the page, a chart
          showing that the plan we badge "best value" delivers 44% FEWER
          tokens per dinar than the tier below it.

          That inversion is real and the repo already records it as an open
          product decision (ZAINO-SUMMARY §9.6, PRICING-MODEL §2.3): Pro is
          sold on model class — frontier and fable — not on volume. A pricing
          page may sell that trade, but it must not draw a chart that argues
          against the badge next to it. The pool sizes stay in the table above,
          where the reader can compare them without being told what they mean.

          tests/pricing-facts.test.ts asserts the ladder by PRICE order —
          solo < pro < starter < max in prompts per dinar — because Zaino Pro
          is cheaper than Starter and delivers more per dinar. */}
    </section>
  );
}

/* ── 3. Rates ──────────────────────────────────────────────────────────── */

function Rates({ rates }: { rates: typeof import("@/lib/pricing/facts").RATES }) {
  const t = useT();
  return (
    <section aria-labelledby="rates-title" className="min-w-0">
      <div className="max-w-2xl">
        <h2
          id="rates-title"
          className="text-balance text-xl font-semibold tracking-tight text-foreground"
        >
          {t("pricing.rates.title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("pricing.rates.lede")}
        </p>
      </div>

      <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-left">
              <th scope="col" className="px-4 py-3 font-medium">
                {t("pricing.rates.model")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {t("pricing.rates.input")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {t("pricing.rates.output")}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {t("pricing.rates.cacheRead")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr
                key={r.alias}
                className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/30"
              >
                <td className="px-4 py-3">
                  <code className="font-mono text-[13px] font-semibold text-foreground">
                    {r.alias}
                  </code>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {r.note}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-foreground">
                  ${r.input.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-foreground">
                  ${r.output.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-muted-foreground">
                  ${r.cacheRead.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {t("pricing.rates.footer")}
      </p>
    </section>
  );
}

/* ── primitives ────────────────────────────────────────────────────────── */

function Li({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-muted-foreground">
      <Check className="mt-0.5 size-3.5 shrink-0 text-foreground" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

/** A check, a dash, or the literal value. Never an empty cell. */
function Cell({ value, t }: { value: string; t: (key: string) => string }) {
  const isDash = value === "—";
  return (
    <td className="px-4 py-3">
      {isDash ? (
        <Minus
          className="size-3.5 text-muted-foreground/40"
          aria-label={t("pricing.compare.notIncluded")}
        />
      ) : value === "Yes" || value === "Oui" ? (
        <Check className="size-3.5 text-foreground" aria-label={t("pricing.compare.included")} />
      ) : (
        <span className="text-[13px] tabular-nums text-foreground">
          {value}
        </span>
      )}
    </td>
  );
}
