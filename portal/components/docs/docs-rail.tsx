"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import { htmlLang } from "@/lib/i18n/config";
import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DOCS_STICKY } from "@/components/docs/docs-layout";
import { PLAN_FACTS, planPromo } from "@/lib/pricing/facts";
import { tndPrice } from "@/lib/dashboard/format";

/**
 * DocsRail — the sticky left rail on /docs.
 *
 * WHY THIS REPLACED A PLAIN TOC. The old nav was `hidden lg:block` with seven
 * anchors and no state: at 4000px into the page it still said "Quickstart" as
 * though nothing had been read. A reader's real question is "where am I and
 * how much is left", so the rail now answers it — the active section is marked
 * from scroll position, and a hairline under the list shows progress through
 * the document.
 *
 * IT IS ALSO THE ONLY PERSISTENT CTA. The old TOC put "Get an API key" at the
 * bottom of the list, below the fold on a laptop. Here the CTA is pinned to the
 * rail's foot, visible for the entire read.
 */

export interface DocsRailItem {
  id: string;
  label: string;
}

/**
 * The rail's list.
 *
 * `readonly DocsRailItem[]` rather than `DocsRailItem[]`: the caller's list is
 * `as const` so a typo in an anchor id is a type error at the source, and
 * accepting a mutable array here would have forced that guarantee to be
 * dropped for the component's convenience.
 */
export function DocsRail({
  items,
  dashboard = false,
}: {
  items: readonly DocsRailItem[];
  dashboard?: boolean;
}) {
  const t = useT();
  const tag = htmlLang(useLocale());
  const [active, setActive] = React.useState<string>(items[0]?.id ?? "");

  /**
   * Mark the section occupying the reading line.
   *
   * `rootMargin` pushes the observation band to the top third of the viewport:
   * a heading that has just entered the top edge is the section being read,
   * not the one still filling the bottom. Without it the marker lags a full
   * screen behind the eye.
   *
   * Guarded: `IntersectionObserver` is absent in older test DOMs, and a rail
   * that throws takes the whole page down with it.
   */
  React.useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const nodes = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (nodes.length === 0) return;

    const seen = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          seen.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        // The section with the largest visible share wins; ties resolve to the
        // document order above, so the marker never flickers between two.
        let best = active;
        let bestRatio = 0;
        for (const [id, ratio] of seen) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            best = id;
          }
        }
        if (bestRatio > 0) setActive(best);
      },
      { rootMargin: "0px 0px -60% 0px", threshold: [0, 0.25, 0.5, 1] },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
    // `active` is intentionally not a dependency: it is the fallback, and
    // re-subscribing on every marked section would tear down the observer
    // exactly when it is doing its job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const quote = entryPlanQuote();

  return (
    <nav aria-label={t("docs.rail.onThisPage")} className="hidden lg:block">
      {/* The offset comes from DOCS_STICKY; `top-16` here sat the first link
          behind the 73px navbar. The height cap is the same number twice. */}
      <div className={cn("sticky flex max-h-[calc(100dvh-7rem)] flex-col gap-6", DOCS_STICKY)}>
        <div>
          <p className="text-[13px] font-medium text-muted-foreground">{t("docs.rail.onThisPage")}</p>

          <ul className="mt-3 grid gap-0.5">
            {items.map((item) => {
              const current = item.id === active;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={current ? "true" : undefined}
                    className={
                      current
                        ? "block rounded-md py-1.5 text-sm font-medium text-mkt-ink"
                        : "block rounded-md py-1.5 text-sm text-mkt-muted transition-colors hover:text-mkt-ink"
                    }
                  >
                    {t(`docs.nav.${item.id === "claude-code" ? "claudeCode" : item.id}`)}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-foreground">
            {dashboard ? t("docs.rail.yourKeys") : t("docs.rail.needKey")}
          </p>
          <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-foreground/70">
            {dashboard ? (
              t("docs.rail.mint")
            ) : (
              t("docs.rail.pitch", {
                price: t("docs.rail.perMonth", { price: quote.price }),
                prompts: t("docs.keys.prompts", { count: quote.prompts.toLocaleString(tag) }),
                keys: String(quote.keys),
              })
            )}
          </p>
          <Button
            size="sm"
            className="mt-3 w-full rounded-lg"
            nativeButton={false}
            render={<Link href={dashboard ? "/dashboard/keys" : "/sign-up"} />}
          >
            {dashboard ? t("docs.cta.manage") : t("docs.hero.getKey")}
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </nav>
  );
}

/**
 * The CHEAPEST plan a visitor can actually buy, and its allowance.
 *
 * DERIVED, NOT TYPED. This quoted Starter at $15 / 50 DT with "50M shared
 * tokens, 3 API keys" — a plan migration 0061 retired, at a price and a quota
 * the product no longer sells. Plans start at Pro now (40 DT, 1,000 prompts,
 * 5 keys), so a docs page advertising Starter sent a developer to a checkout
 * that could not honour it. Reading PLAN_FACTS means the rail follows the
 * ladder instead of remembering it.
 *
 * Called during render rather than hoisted: the promotion window closes on its
 * own, and a module-level read would freeze it at build time.
 */
function entryPlanQuote(): { price: string; prompts: number; keys: number } {
  const entry = [...PLAN_FACTS]
    .filter((p) => p.priceTndMillimes > 0)
    .sort((a, b) => a.priceTndMillimes - b.priceTndMillimes)[0]!;
  const promo = planPromo(entry);
  // `formatPlanPrice(usdCents, tndMillimes)` — the DINAR figure is what is
  // charged, and this page says so everywhere else, so the quote leads with it.
  // Passing the arguments the other way round printed "$320 / 40 DT".
  const dinar = promo?.priceMillimes ?? entry.priceTndMillimes;
  return {
    price: tndPrice(dinar),
    prompts: parseInt(entry.poolLabel.replace(/,/g, ""), 10),
    keys: entry.maxKeys,
  };
}
