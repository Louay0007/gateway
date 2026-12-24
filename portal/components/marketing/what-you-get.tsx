import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Cable,
  Receipt,
  ShieldCheck,
  Wallet,
} from "lucide-react";

import { Ambient } from "@/components/marketing/ambient";
import { MagicCard } from "@/components/ui/magicui/magic-card";
import { FEATURED_PLAN, PLAN_FACTS, FREE_LABEL } from "@/lib/pricing/facts";
import { TIERS } from "@/components/docs/docs-data";
import { getT } from "@/lib/i18n/server";

/**
 * "What you actually get" — the marketing answer, in four cards.
 *
 * THE COMPONENT IS MAGIC UI'S `MagicCard` (MIT, vendored in
 * components/ui/magicui/magic-card.tsx): a bordered card whose edge lights up
 * under the pointer. It replaces a hand-built card whose only motion was a
 * hairline on hover, and it is used on exactly four cards — the four claims a
 * buyer has to believe — so the glow means "this one is a real promise" rather
 * than decorating everything.
 *
 * WHY A MESH, NOT A BENTO. The first draft of this section was a three-column
 * bento with two cells spanning double. It looked like a dashboard. A
 * marketing section should read as four things worth knowing, so this is a
 * plain 2×2 with equal weight and unequal copy.
 *
 * COPY COMES FROM METERING_PROOF where it exists, so /pricing and the landing
 * page cannot say different things. The two cards that are not pricing claims
 * (coverage, aliases) are about the product and are written here.
 */

const entry = [...PLAN_FACTS].sort(
  (a, b) => a.priceTndMillimes - b.priceTndMillimes,
)[0]!;
const featured = PLAN_FACTS.find((p) => p.code === FEATURED_PLAN)!;

export async function WhatYouGet({ className }: { className?: string }) {
  const { t } = await getT();
  const CARDS = [
    {
      Icon: Boxes,
      eyebrow: t("mkt.whatYouGet.card1.eyebrow"),
      title: t("mkt.whatYouGet.card1.title"),
      body: t("mkt.whatYouGet.card1.body", {
        pool: entry.poolLabel,
        plan: entry.name,
      }),
      href: "/models",
      cta: t("mkt.whatYouGet.card1.cta"),
    },
    {
      Icon: Cable,
      eyebrow: t("mkt.whatYouGet.card2.eyebrow"),
      title: t("mkt.whatYouGet.card2.title"),
      body: t("mkt.whatYouGet.card2.body"),
      href: "/connect",
      cta: t("mkt.whatYouGet.card2.cta"),
    },
    {
      Icon: Receipt,
      eyebrow: t("pricing.proof.3.title"),
      title: t("pricing.proof.1.title"),
      body: t("pricing.proof.1.body"),
      href: "/pricing",
      cta: t("mkt.whatYouGet.card3.cta"),
    },
    {
      Icon: Wallet,
      eyebrow: t("pricing.proof.3.title"),
      title: t("pricing.proof.3.title"),
      body: t("pricing.proof.3.body"),
      href: "/pricing",
      cta: t("mkt.whatYouGet.card4.cta"),
    },
  ] as const;

  return (
    <section
      id="what-you-get"
      aria-labelledby="what-you-get-heading"
      className={`relative overflow-hidden px-4 py-16 sm:px-6 sm:py-20 lg:px-8 ${className ?? ""}`}
    >
      <Ambient />
      <div className="mx-auto max-w-6xl">
        <div className="max-w-[54ch]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mkt-faint">
            {t("mkt.whatYouGet.eyebrow")}
          </p>
          <h2
            id="what-you-get-heading"
            className="mt-3 font-sans text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-mkt-ink sm:text-4xl"
          >
            {t("mkt.whatYouGet.title")}
            <span className="mt-1 block text-mkt-muted">
              {t("mkt.whatYouGet.titleMuted")}
            </span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-mkt-muted">
            {t("mkt.whatYouGet.body")}
          </p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2">
          {CARDS.map(({ Icon, eyebrow, title, body, href, cta }) => (
            <MagicCard key={title} className="rounded-2xl">
              <div className="flex h-full flex-col justify-between p-6 sm:p-7">
                <div>
                  <span className="flex items-center gap-2">
                    <Icon
                      aria-hidden
                      className="size-4 text-mkt-accent"
                      strokeWidth={1.9}
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mkt-faint">
                      {eyebrow}
                    </span>
                  </span>
                  <h3 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-mkt-ink">
                    {title}
                  </h3>
                  <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-mkt-muted">
                    {body}
                  </p>
                </div>
                <Link
                  href={href}
                  className="mt-5 inline-flex w-fit items-center gap-1 text-sm font-medium text-mkt-accent underline-offset-4 hover:underline"
                >
                  {cta}
                  <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              </div>
            </MagicCard>
          ))}
        </div>

        {/* The one ask in the section. */}
        <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-mkt-accent/30 bg-mkt-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-start gap-3">
            <ShieldCheck
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-mkt-accent"
              strokeWidth={1.9}
            />
            <div>
              <p className="text-base font-semibold text-mkt-ink">
                {t("mkt.whatYouGet.featured", { name: featured.name })}
              </p>
              <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-mkt-muted">
                {t("mkt.whatYouGet.featuredBody", {
                  pool: featured.poolLabel,
                  keys: String(featured.maxKeys),
                  free: FREE_LABEL,
                })}
              </p>
            </div>
          </div>
          <Link
            href="/pricing"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-xl bg-mkt-accent px-4 text-sm font-medium text-mkt-accent-ink transition-opacity hover:opacity-90 sm:self-auto"
          >
            {t("mkt.whatYouGet.compare")}
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>

        {/* The trade-off is real but it is only about Fable and the prompt
            count — Pro reaches three of the four aliases, Max adds fable. The
            old line asked "calling all four?" as if the choice were a
            config exercise; this says what the choice actually costs. */}
        <p className="mt-4 text-xs leading-relaxed text-mkt-muted">
          {t("mkt.whatYouGet.tradeoff", {
            aliases: TIERS.map((tier) => tier.alias).join(", "),
          })}
        </p>
      </div>
    </section>
  );
}
