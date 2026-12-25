"use client";

import { useT } from "@/lib/i18n/client";
import * as React from "react";
import { ArrowUpRight } from "lucide-react";

import { Button } from "@/components/ui/button";

import { cn } from "@/lib/utils";
import { PUBLIC_BASE_URL } from "@/components/docs/docs-data";

/**
 * RequestConsole — the page's one working fragment.
 *
 * DIRECTION. This docs surface is built on "the product performs": a software
 * page convinces by doing its job in front of the reader, not by describing it.
 * So the hero's artifact is the actual call — the request a developer will
 * paste, and the response they will get — at true interface size, on one flat
 * stage, plainly on the page. Not a screenshot, not a device frame.
 *
 * WHY IT IS INTERACTIVE. The one decision a reader makes before copying a
 * snippet is *which tier*. Four text buttons set the model in the request and
 * the output rate in the response, so the panel proves the four tiers are real
 * aliases of one endpoint rather than four products. That is the "one live
 * thing": it uses the subject's real content (the real models, the real rates),
 * works by keyboard and thumb, and the whole page reads without it.
 *
 * MARKED data-ui. Inside this root the product's own conventions apply — tighter
 * type, a monospace request body because request bodies ARE code — and the house
 * rules that govern prose do not. Everywhere else on the page, no mono, no
 * eyebrow, no hairline.
 */
const TIERS = [
  { alias: "fast", in: "$1.00", out: "$5.00", note: "docs.console.noteFast" },
  { alias: "smart", in: "$3.00", out: "$15.00", note: "docs.console.noteSmart" },
  { alias: "frontier", in: "$15.00", out: "$75.00", note: "docs.console.noteFrontier" },
  { alias: "fable", in: "$15.00", out: "$75.00", note: "docs.console.noteFable" },
] as const;

export function RequestConsole({ base = PUBLIC_BASE_URL }: { base?: string }) {
  const t = useT();
  const [tier, setTier] = React.useState<(typeof TIERS)[number]["alias"]>("smart");
  const current = TIERS.find((row) => row.alias === tier)!;

  return (
    <div
      data-ui
      className="overflow-hidden rounded-2xl bg-[#0b0b0e] text-white shadow-[0_30px_80px_-40px_rgba(0,0,0,0.55)]"
    >
      {/* The stage bar: tier selector left, the endpoint right. One row, real
          controls, the product's own dark surface. */}
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-1" role="group" aria-label={t("docs.console.tier")}>
          {TIERS.map((row) => (
            <Button
              key={row.alias}
              type="button"
              variant="toggle"
              size="xs"
              onClick={() => setTier(row.alias)}
              aria-pressed={tier === row.alias}
              className={cn(
                "rounded-full px-3 py-1 text-[13px]",
                tier === row.alias
                  ? "bg-white text-black hover:bg-white/90"
                  : "text-white/55 hover:text-white",
              )}
            >
              {row.alias}
            </Button>
          ))}
        </div>
        <span className="ml-auto hidden text-[13px] tabular-nums text-white/45 sm:block">
          {base.replace(/^https:\/\//, "")}
        </span>
      </div>

      <div className="grid md:grid-cols-2">
        {/* REQUEST — real, copyable, the shape an SDK sends. */}
        <div className="border-b border-white/10 p-4 sm:p-5 md:border-b-0 md:border-r">
          <p className="text-[13px] tracking-[0.02em] text-white/45">{t("docs.console.request")}</p>
          <pre className="mt-2 overflow-x-auto font-mono text-[13px] leading-[1.65] text-white/85">
{`curl ${base.replace(/^https:\/\//, "")}/chat/completions \\
  -H "Authorization: Bearer zn-…" \\
  -d '{
    "model": "`}
<span className="text-white">{tier}</span>{`",
    "messages": [
      { "role": "user",
        "content": "Hello from Zaino" }
    ]
  }'`}
          </pre>
        </div>

        {/* RESPONSE — the real shape, streamed as one object. */}
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="text-[13px] tracking-[0.02em] text-white/45">200</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[13px] text-white/70">
              {t("docs.console.streamed")}
            </span>
          </div>
          <pre className="mt-2 overflow-x-auto font-mono text-[12px] leading-[1.6] text-white/70">
{`{
  "model": "`}<span className="text-white">{tier}</span>{`",
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "Hi!"
    }
  }],
  "usage": {
    "in": 14, "out": 8
  }
}`}
          </pre>
        </div>
      </div>

      {/* The consequence of the choice, in figures — the panel's payoff. */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-white/10 px-4 py-3 text-[13px] text-white/55 sm:px-5">
        <span>
          <span className="text-white/85">{t(current.note)}</span> — {t("docs.console.tierNote", { alias: current.alias })}
        </span>
        <span>{t("docs.console.in", { price: current.in })}</span>
        <span>{t("docs.console.out", { price: current.out })}</span>
        <a
          href="/dashboard/keys"
          className="ml-auto inline-flex items-center gap-1 text-white/80 underline-offset-4 hover:underline"
        >
          {t("docs.console.getKey")} <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </div>
  );
}
