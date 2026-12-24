"use client"

import * as React from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

/**
 * Suggestion — the row of starter prompts above the composer.
 *
 * WRAPS INSTEAD OF SCROLLING. This used to be a single `flex-nowrap` row
 * inside `overflow-x-auto`, which meant every prompt past the viewport edge
 * was clipped mid-word with no visible affordance that more existed. A
 * starter prompt the reader cannot see is not a suggestion. Wrapping shows
 * all of them at once and costs one line of height on the empty state,
 * which is the one screen with height to spare.
 *
 * ALIGNED TO THE COMPOSER, not to the pane. The outer `px-4` and the inner
 * `mx-auto max-w-3xl` are the same pair `PromptInput` uses, so the first
 * pill sits on the composer's left edge at every width. Previously the
 * inner row was `w-max`, whose width is its content — so `mx-auto` centered
 * a box that was narrower than the composer and the two edges never lined
 * up.
 *
 * THE PILLS FILL, THEY DO NOT SEND. A click that spends a model call is a
 * guess billed to the user; the field is where they confirm.
 *
 * Every pill is a real button with a visible focus ring, and the group is
 * labelled, so the row is reachable by Tab and announced as one list. An
 * unusually long prompt wraps inside its own pill (`max-w-full`,
 * `whitespace-normal`) rather than overflowing the column.
 */
export function Suggestion({
  suggestions,
  onPick,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  suggestions: string[]
  onPick: (text: string) => void
}) {
  const t = useT()
  if (!suggestions.length) return null

  return (
    <div data-slot="suggestion" className={cn("w-full px-5", className)} {...props}>
      <div
        role="group"
        aria-label={t("chat.ai.suggestedAria")}
        // Two columns on a phone: six pills stacked one per row ate a third
        // of the empty screen before the composer. Each pill still wraps its
        // own text, and from `sm` up the row goes back to inline wrapping.
        className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2"
      >
        {suggestions.map((s) => (
          <Button
            key={s}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPick(s)}
            title={s}
            // `h-auto` because a two-line pill must grow with its own text
            // instead of being clipped to the primitive's fixed `h-7`.
            className="h-auto min-h-8 w-full min-w-0 max-w-full shrink-0 justify-start rounded-full px-3 py-1.5 text-left text-[12px] leading-snug font-medium whitespace-normal sm:w-auto sm:px-4 sm:py-2 sm:text-[13px]"
          >
            {s}
          </Button>
        ))}
      </div>
    </div>
  )
}
