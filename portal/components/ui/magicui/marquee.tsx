import { type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Marquee — Magic UI (MIT), vendored.
 *
 * WHAT CHANGED. The registry version animates through `animate-marquee`, a
 * utility from Magic UI's own `@theme`. This app has no such theme, so the
 * keyframes live in a scoped `<style>` and the animation is declared inline.
 *
 * THE `--gap` IS A REAL CSS VARIABLE, not Tailwind's arbitrary-property
 * syntax (`gap-(--gap)`), which is a newer Tailwind than this app pins. It is
 * set once on the row so the layout gap and the keyframe's
 * `translateX(calc(-100% - var(--gap)))` read the same number — a gap the
 * loop does not know about is a visible stutter every restart.
 *
 * PAUSING IS THE DEFAULT, not an option. A marketing marquee you cannot stop
 * is a marquee you cannot read, and it is a WCAG 2.2.2 failure the moment it
 * carries meaning (2.2.2 requires a pause for motion over five seconds).
 * Keyboard users reach it: the track is focusable and pauses on focus too.
 */
export function Marquee({
  className,
  reverse = false,
  pauseOnHover = true,
  children,
  vertical = false,
  repeat = 4,
  gap = "1rem",
  duration = "40s",
  "aria-label": ariaLabel,
  ...props
}: ComponentPropsWithoutRef<"div"> & {
  reverse?: boolean;
  pauseOnHover?: boolean;
  vertical?: boolean;
  repeat?: number;
  gap?: string;
  duration?: string;
}) {
  return (
    <>
      <style>{`
        @keyframes mkt-marquee { from { transform: translateX(0); } to { transform: translateX(calc(-100% - var(--gap))); } }
        @keyframes mkt-marquee-y { from { transform: translateY(0); } to { transform: translateY(calc(-100% - var(--gap))); } }
        .mkt-marquee-track { animation: mkt-marquee var(--duration) linear infinite; }
        .mkt-marquee-track[data-vertical="true"] { animation-name: mkt-marquee-y; }
        ${pauseOnHover ? ".mkt-marquee:hover .mkt-marquee-track, .mkt-marquee:focus-within .mkt-marquee-track { animation-play-state: paused; }" : ""}
        @media (prefers-reduced-motion: reduce) { .mkt-marquee-track { animation: none; } }
      `}</style>
      <div
        {...props}
        aria-label={ariaLabel}
        tabIndex={pauseOnHover ? 0 : undefined}
        style={{ ["--gap" as string]: gap, ["--duration" as string]: duration }}
        className={cn(
          "mkt-marquee group flex overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mkt-accent",
          vertical ? "flex-col" : "flex-row",
          className,
        )}
      >
        {Array(repeat)
          .fill(0)
          .map((_, i) => (
            <div
              key={i}
              /*
               * The first copy is the real content; the rest exist only to
               * make the loop seamless and would repeat it to a screen reader.
               *
               * `inert` AS WELL AS `aria-hidden`, and the pair is not
               * belt-and-braces. These tracks hold real links, and a focusable
               * element inside `aria-hidden` is an accessibility violation —
               * a keyboard user tabbing through the rail would land on three
               * invisible copies of every chip. `inert` removes the whole
               * subtree from focus order and the a11y tree at once; verified
               * by tabbing, not assumed.
               */
              aria-hidden={i > 0 ? true : undefined}
              inert={i > 0 ? true : undefined}
              data-vertical={vertical}
              className={cn("mkt-marquee-track flex shrink-0 justify-around", vertical ? "flex-col" : "flex-row")}
              style={{ gap, animationDirection: reverse ? "reverse" : undefined }}
            >
              {children}
            </div>
          ))}
      </div>
    </>
  );
}
