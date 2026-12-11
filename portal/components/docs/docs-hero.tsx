import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DOCS_WRAP } from "@/components/docs/docs-layout";
import { RequestConsole } from "@/components/docs/docs-console";

/**
 * DocsHero — the first screen, built on "the product performs".
 *
 * The claim is short and left-aligned; under it the real call sits at true
 * interface size, because that IS the product a developer came to judge. No
 * eyebrow, no numbered step list, no fact tiles — the values a reader needs
 * (base URL, auth, tier) are inside the console where they are used, not
 * enumerated in boxes above it.
 */
export function DocsHero({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <header className="bg-mkt-bg">
      <div
        className={cn(
          DOCS_WRAP,
          dashboard
            ? "py-8"
            : "pt-[6.25rem] pb-16 sm:pt-[6.5rem] sm:pb-20 lg:pt-[7.5rem] lg:pb-24",
        )}
      >
        <div className={cn("grid gap-10", dashboard ? "" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16")}>
          <div className="min-w-0">
            <h1
              className={cn(
                "text-balance font-semibold tracking-[-0.035em] text-foreground",
                dashboard
                  ? "max-w-[30ch] text-2xl leading-tight"
                  : "max-w-[15ch] text-[2.75rem] leading-[0.95] sm:text-6xl lg:text-[4.25rem]",
              )}
            >
              One API for every model.
            </h1>
            <p
              className={cn(
                "text-pretty text-foreground/75",
                dashboard ? "mt-2 max-w-[52ch] text-sm leading-normal" : "mt-5 max-w-[46ch] text-[1.0625rem] leading-relaxed sm:text-lg",
              )}
            >
              {dashboard ? (
                <>
                  Your key, your plan&apos;s tiers, and the exact configs for
                  Codex and Claude Code — everything below works with the keys
                  on your{" "}
                  <Link href="/dashboard/keys" className="font-medium text-foreground underline decoration-mkt-line-strong underline-offset-4 hover:decoration-mkt-ink">
                    keys page
                  </Link>
                  .
                </>
              ) : (
                <>
                  A single OpenAI- and Anthropic-compatible endpoint with four
                  model tiers and one monthly prompt allowance per plan. Point any SDK
                  at it, paste one snippet, and you are calling.
                </>
              )}
            </p>

            {!dashboard && (
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<Link href="/sign-up" />}
                  className="h-12 rounded-full bg-foreground px-6 text-[15px] font-medium text-background hover:bg-foreground/90"
                >
                  Get an API key
                  <ArrowRight className="size-4" />
                </Button>
                <Link
                  href="#quickstart"
                  className="text-[15px] font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
                >
                  Jump to the first request
                </Link>
              </div>
            )}
          </div>

          {/* The artifact. On desktop it sits beside the claim; on a phone it
              follows, full width. `min-w-0` so the code scrolls inside it. */}
          <div className="min-w-0">
            <RequestConsole />
          </div>
        </div>
      </div>
    </header>
  );
}

/**
 * DocsCta — the closing ask, as one band.
 *
 * Kept out of the sections on purpose: it is the single place the page asks for
 * something, and burying it in the last section made it read as one more fact.
 */
export function DocsCta({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <div className="mt-20 rounded-2xl bg-muted px-6 py-10 sm:px-10 sm:py-12">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-[46ch]">
          <p className="text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[1.75rem]">
            Ready to make your first call?
          </p>
          <p className="mt-2 text-[15px] leading-relaxed text-foreground/75">
            {dashboard
              ? "Mint a key on the keys page — it inherits your plan's tiers and limits."
              : "Create an account to chat free, 30 messages a day. Need an API key? Start the 3-day trial or pick a plan — pay by card, your first key is seconds away."}
          </p>
        </div>
        <Button
          size="lg"
          nativeButton={false}
          render={<Link href={dashboard ? "/dashboard/keys" : "/sign-up"} />}
          className="h-12 shrink-0 rounded-full bg-foreground px-6 text-[15px] font-medium text-background hover:bg-foreground/90"
        >
          {dashboard ? "Manage keys" : "Get an API key"}
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
