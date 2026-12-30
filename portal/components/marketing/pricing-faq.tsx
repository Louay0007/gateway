"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { cn } from "@/lib/utils";
import { pricingFor } from "@/lib/pricing/facts";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * PricingFaq — the questions under pricing.
 *
 * Simple on purpose: no card, no border box — just rows on the page, one
 * open at a time. The answer expands with a grid-rows transition (0fr → 1fr)
 * so it animates smoothly without measuring heights, and the plus icon
 * rotates into an × when open. Rows fade up in sequence on mount.
 */
export function PricingFaq() {
  const locale = useLocale();
  const t = useT();
  const { PRICING_FAQ } = pricingFor(locale);
  const [open, setOpen] = React.useState<number | null>(0);

  return (
    <section aria-labelledby="pricing-faq-title">
      <h2
        id="pricing-faq-title"
        className="text-2xl font-semibold tracking-tight text-foreground"
      >
        {t("pricing.faq.title")}
      </h2>

      <div className="mt-6">
        {PRICING_FAQ.map((item, i) => {
          const isOpen = open === i;
          return (
            <div
              key={item.q}
              className="animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both motion-reduce:animate-none"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : i)}
                aria-expanded={isOpen}
                aria-controls={`pricing-faq-${i}`}
                className="flex h-auto w-full min-w-0 items-center justify-between gap-3 border-b border-border py-4 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 text-[15px] font-medium text-foreground">
                  {item.q}
                </span>
                <Plus
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out",
                    isOpen && "rotate-45 text-foreground",
                  )}
                  aria-hidden
                />
              </button>
              <div
                id={`pricing-faq-${i}`}
                className={cn(
                  "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
                  isOpen ? "[grid-template-rows:1fr]" : "[grid-template-rows:0fr]",
                )}
              >
                <div className="overflow-hidden">
                  <p className="max-w-2xl pb-5 pt-3 text-[13.5px] leading-relaxed text-muted-foreground">
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
