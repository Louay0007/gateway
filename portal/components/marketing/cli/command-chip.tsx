"use client";

import { useT } from "@/lib/i18n/client";
import * as React from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A single-line command with a copy control.
 *
 * WHY NOT CodeBlock. The docs `CodeBlock` carries a filename header and a
 * scrolling body — right for a snippet you read, wrong for a command you run:
 * `npm install -g zaino-ai` is eleven words and a header bar would be taller
 * than the instruction. This keeps one line, keeps the copy affordance, and
 * scrolls horizontally instead of wrapping, because a wrapped command is a
 * command that no longer copies the way it reads.
 *
 * The copy fallback matters here for the same reason it does in CodeBlock:
 * the portal is served over plain HTTP on a LAN in local runs, where
 * `navigator.clipboard` is unavailable.
 */
export function CommandChip({
  command,
  tone = "dark",
  variant = "block",
  className,
}: {
  command: string;
  /** Follows the surface it sits on, so the chip never fights its band. */
  tone?: "dark" | "light";
  /** `block` fills its row; `inline` fits the text with a hint of padding. */
  variant?: "block" | "inline";
  className?: string;
}) {
  const t = useT();
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(command);
      } else {
        const el = document.createElement("textarea");
        el.value = command;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className={cn(
        "group/chip flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2",
        variant === "block" ? "w-full" : "w-fit max-w-full",
        tone === "dark"
          ? "border-white/12 bg-white/[0.04] hover:border-white/20"
          : "border-mkt-line bg-mkt-surface hover:border-mkt-line-strong",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "shrink-0 select-none font-mono text-[13px] leading-none",
          tone === "dark" ? "text-white/35" : "text-mkt-faint",
        )}
      >
        $
      </span>
      <code
        className={cn(
          /* WRAPS RATHER THAN CLIPS. A nowrap line that scrolls is correct for
           * a snippet you intend to read whole, but on this page a clipped
           * command at rest looks like the page is broken — the Act card used
           * to cut at `"add a rate limit to` and the jq pipeline at
           * `== "agent_ev`. `break-words` keeps a long token inside the box,
           * and the copies still carry the single-line original because the
           * handler writes `command`, not the rendered text. */
          "min-w-0 flex-1 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap",
          tone === "dark" ? "text-white/90" : "text-mkt-ink",
        )}
      >
        {command}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={copy}
        aria-label={copied ? t("ui.commandCopied", { command }) : t("ui.copyCommand", { command })}
        className={cn(
          "shrink-0 rounded-md",
          tone === "dark"
            ? "text-white/45 hover:bg-white/10 hover:text-white"
            : "text-mkt-muted hover:bg-mkt-bg hover:text-mkt-ink",
        )}
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      </Button>
    </div>
  );
}
