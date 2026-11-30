import * as React from "react"
import { cn } from "cn"

/**
 * Textarea — the multi-line twin of `Input`.
 *
 * WHY THIS EXISTS. Four settings fields were hand-rolled `<textarea>`s with
 * their own `rounded-lg border border-border bg-background` strings, which
 * drifted from `Input` in three visible ways: no `focus-visible:ring-3`, a
 * different border colour (`--border` instead of `--input`), and no
 * `aria-invalid` treatment. On one screen a text field and a paragraph field
 * looked like two different products.
 *
 * Every value here is copied from `input.tsx` on purpose — the pair must
 * stay interchangeable, and the design-system test treats them as one family.
 * `field-sizing-content` is deliberately NOT used: a `rows`-sized box that
 * then grows on every keystroke makes a settings page jump under the cursor.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "w-full min-w-0 resize-y rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base leading-relaxed transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
