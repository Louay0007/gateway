"use client";

import { useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { Button } from "@/components/ui/button";
import { cliContentFor } from "@/lib/content/cli";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * The sticky section rail.
 *
 * WHY IT EXISTS. The page is roughly 9,500px tall and a reader arrives with one
 * question — "how do I run it on CI" — not with the intention of reading it
 * top to bottom. The rail shows where they are, how much is left, and lets them
 * jump without scrolling back to the top.
 *
 * IT IS ALSO THE PROGRESS INDICATOR. A violet line fills as the document is
 * read, driven by a ScrollTrigger on the whole article rather than a scroll
 * event: one listener, no per-frame work, and it stays correct when images or
 * fonts reflow the page underneath it.
 *
 * THE ACTIVE STATE COMES FROM OBSERVATION, NOT THE SCROLL OFFSET. Each section
 * registers itself; whichever is nearest the reading line wins. Deriving it
 * from a single scroll number broke as soon as a section was shorter than the
 * viewport.
 */
export function SectionRail() {
  const locale = useLocale();
  const t = useT();
  const { SECTIONS } = cliContentFor(locale);
  const [activeId, setActiveId] = useState<string>(SECTIONS[0]?.id ?? "");
  const [progress, setProgress] = useState(0);
  const [stuck, setStuck] = useState(false);
  const rail = useRef<HTMLElement>(null);

  useEffect(() => {
    const triggers: ScrollTrigger[] = [];

    const sections = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (!sections.length) return;

    // A section becomes current once its top has passed 35% of the viewport,
    // and stays current until the next one does. `onEnterBack`/`onLeaveBack`
    // keep the highlight correct when scrolling up, which a one-way enter
    // trigger gets wrong.
    sections.forEach((el) => {
      const id = el.id;
      triggers.push(
        ScrollTrigger.create({
          trigger: el,
          start: "top 35%",
          end: "bottom 35%",
          onEnter: () => setActiveId(id),
          onEnterBack: () => setActiveId(id),
        }),
      );
    });

    // Document progress, measured across the article rather than the page, so
    // the footer does not count as "read".
    const first = sections[0]!;
    const article = first.parentElement ?? document.body;
    triggers.push(
      ScrollTrigger.create({
        trigger: article,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => setProgress(self.progress),
      }),
    );

    // The rail's own threshold: it stops being a header decoration and becomes
    // a persistent tool once the hero is gone.
    triggers.push(
      ScrollTrigger.create({
        trigger: article,
        start: "top 80px",
        onToggle: (self) => setStuck(self.isActive),
      }),
    );

    return () => {
      triggers.forEach((t) => t.kill());
    };
  }, []);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    // Move focus to the section heading so the jump is usable with a keyboard
    // and a screen reader announces where it landed.
    const heading = document.getElementById(`${id}-heading`);
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  };

  return (
    /* The rail sits OUTSIDE the padded sections, so it needs its own gutter
       rather than negative margins to cancel theirs — a `-mx-4` here pushed
       the strip 32px past the viewport at every width. */
    <div
      className={[
        "sticky top-0 z-30 border-b transition-colors duration-300",
        stuck
          ? "border-white/10 bg-[var(--mkt-bg)]/88 backdrop-blur-xl"
          : "border-transparent bg-transparent",
      ].join(" ")}
    >
      <nav aria-label={t("cli.rail.aria")} className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* The rail scrolls horizontally on a phone, where seven labels will
            not fit. The global rule already thins the scrollbar; hiding it
            entirely would remove the only cue that the strip continues, so it
            is left visible. */}
        <div className="flex items-center gap-1 overflow-x-auto py-2.5">
          {SECTIONS.map((s) => {
            const isActive = s.id === activeId;
            return (
              <Button
                key={s.id}
                type="button"
                variant="ghost"
                onClick={() => go(s.id)}
                aria-current={isActive ? "true" : undefined}
                className={[
                  "relative h-auto shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-normal transition-colors duration-200",
                  "hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60",
                  isActive
                    ? "text-white hover:bg-transparent"
                    : "text-white/45 hover:bg-white/[0.05] hover:text-white/80",
                ].join(" ")}
              >
                {s.label}
                {isActive ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2.5 -bottom-px h-[1.5px] rounded-full bg-[var(--mkt-accent)]"
                  />
                ) : null}
              </Button>
            );
          })}
        </div>
        {/* The read-progress line sits on the container's own bottom edge, so
            it doubles as the border the stuck state draws. */}
        <div
          aria-hidden
          className="relative h-px w-full"
          style={{ background: stuck ? "rgb(255 255 255 / 0.06)" : "transparent" }}
        >
          <div
            className="h-full origin-left bg-[var(--mkt-accent)] transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </nav>
    </div>
  );
}
