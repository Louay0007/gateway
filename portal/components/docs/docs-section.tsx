import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { DOCS_PROSE, DOCS_SECTION } from "@/components/docs/docs-layout";

/**
 * Section — the page's repeating unit, after the redesign.
 *
 * WHAT LEFT AND WHY. The old unit carried a ghost numeral in the left gutter
 * (01, 02 …), a small kicker above the heading, and a hairline under every
 * step label. All three are tells the design gate flags: decorative index
 * numbers, eyebrow labels, and thin rules used as decoration rather than
 * structure. None of them told the reader anything the heading already did, so
 * they are gone. Order is now carried by position and the heading; separation
 * by space and a step in tone, not by a rule.
 *
 * THE SHAPE IS TWO ZONES AT TWO WIDTHS. The heading and its lede sit at the
 * reading measure (DOCS_PROSE, 68ch); the content below breaks out to the full
 * content column, so a code block or a table can be wider than the paragraph
 * introducing it. That split is the page's one structural idea and the reason
 * it can be 1680px wide without an unreadable line.
 *
 * `kicker` is accepted and ignored: the committed Section other callers were
 * written against required it, and this rebuild does not render eyebrows. Taking
 * the prop lets both shapes typecheck during the change instead of forcing a
 * one-shot edit of every caller.
 */
export function Section({
  id,
  title,
  body,
  children,
}: {
  id: string;
  title: ReactNode;
  body?: ReactNode;
  kicker?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(DOCS_SECTION, "grid grid-cols-[minmax(0,1fr)] gap-6")}
    >
      <div className="min-w-0">
        <h2
          id={`${id}-title`}
          className="max-w-[24ch] text-balance text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-foreground sm:text-[2.125rem]"
        >
          {title}
        </h2>

        {body ? (
          <div
            className={cn(
              DOCS_PROSE,
              "mt-3 text-pretty text-[1.0625rem] leading-relaxed text-foreground/75",
            )}
          >
            {body}
          </div>
        ) : null}
      </div>

      {/* The breakout. `minmax(0,1fr)`, never a bare grid: a bare grid sizes to
          max-content, and one long code line would set the column wider than the
          phone. The track must be told it may shrink. */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">{children}</div>
    </section>
  );
}
