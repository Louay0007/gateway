"use client"

import * as React from "react"
import { cn } from "cn"
import { Brain, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button";

/**
 * Reasoning — the model's deliberation, collapsed and never merged into the
 * answer.
 *
 * OPENS WHILE STREAMING, FOLDS WHEN IT ENDS. While the model is thinking, a
 * spinner with nothing in it looks stalled, so the trace is open and the
 * header reads "Thinking…"; once the answer starts the panel collapses to
 * "Thought process", because deliberation is context, not the reply.
 *
 * Folding is one-way after the turn ends (a user who opens it keeps it
 * open; a user who never opens it is never shown a wall of self-talk). The
 * text is `aria-expanded`-ed on the trigger so a screen reader gets the same
 * state the eye does.
 *
 * THE COLLAPSE IS A GRID-ROW ANIMATION, not a measured `max-height`.
 *
 * The measured version (prompt-kit's, and this file's first port) reads the
 * body's `scrollHeight` and animates `max-height` to it. It clips: the
 * measurement runs before webfonts settle and before a streamed trace has
 * finished laying out, so the panel freezes at a height from an earlier
 * frame — a live "Thinking…" trace showed one and a half lines with the rest
 * cut mid-glyph. `grid-template-rows: 0fr → 1fr` animates to the content's
 * OWN height with no number to get wrong, so it cannot clip and needs no
 * ResizeObserver to chase a growing trace.
 */
export function Reasoning({
  text,
  live = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  text: string
  /** True while the turn is still streaming. */
  live?: boolean
}) {
  const [open, setOpen] = React.useState(live)

  React.useEffect(() => {
    if (!live) setOpen(false)
  }, [live])

  if (!text) return null

  return (
    <div data-slot="reasoning" className={cn("mb-4", className)} {...props}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full justify-start gap-1.5 px-1.5 py-1 text-left text-[13px] font-medium text-muted-foreground"
      >
        <Brain
          className={cn("size-4", live && "animate-pulse motion-reduce:animate-none")}
          aria-hidden
        />
        <span className={cn(live && "thinking-shimmer")}>
          {live ? "Thinking…" : "Thought process"}
        </span>
        {live ? (
          <span aria-hidden className="thinking-dot inline-block size-1.5 rounded-full bg-foreground/70" />
        ) : null}
        <ChevronDown
          className={cn("ml-auto size-4 transition-transform duration-200", open && "rotate-180")}
          aria-hidden
        />
      </Button>

      {/*
        `inert` while closed: the trace is a focusable scroll region, and a
        collapsed panel must not leave a keyboard stop inside content the eye
        cannot see. The transition is on the grid row, so the content keeps
        its real height and simply reveals.
      */}
      <div
        inert={!open}
        className={cn(
          "grid overflow-hidden transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0">
          <div
            className={cn(
              "chat-scroll mt-2.5 max-h-72 overflow-y-auto border-l-2 border-border pl-3.5",
              "text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground",
            )}
          >
            {text}
          </div>
        </div>
      </div>
    </div>
  )
}
