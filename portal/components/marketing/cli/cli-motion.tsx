"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * The page's single motion layer.
 *
 * WHY ONE NULL-RENDERING COMPONENT INSTEAD OF SEVENTY CLIENT CARDS. The whole
 * page stays a server component — every heading, flag and command is in the
 * HTML a crawler or an answer engine reads — and this mounts one effect that
 * animates whatever is marked up with `data-cli-*`. That keeps the motion in a
 * single place that can be reverted as a unit, which is what stops a
 * ScrollTrigger from surviving a client-side navigation and firing against
 * nodes that no longer exist.
 *
 * EVERY RULE HERE IS OMIT-ABLE. With JavaScript off or reduced-motion on, the
 * page renders at its natural state: nothing is hidden behind a class that a
 * script has to remove, because `gsap.from()` writes its start values only
 * when it is actually about to run.
 *
 * MOTION DISCIPLINE. Only `transform` and `opacity` are animated — both are
 * compositor properties, so no frame touches layout. Staggers are 25–80ms:
 * enough to read as a sequence at a hundred rows, short enough that the last
 * row is not still arriving while the reader has moved on.
 */
export function CliMotion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const ctx = gsap.context(() => {
      // The hero headline arrives word by word. `yPercent` on a word wrapped
      // in an overflow-hidden box is the cheapest "rise out of the line"
      // there is, and it cannot break the line box the way a y-offset can.
      const headline = gsap.utils.toArray<HTMLElement>("[data-cli-hero-line]");
      if (headline.length) {
        headline.forEach((line, i) => {
          const words = line.querySelectorAll<HTMLElement>("[data-cli-hero-word]");
          gsap.from(words, {
            yPercent: 118,
            duration: 0.95,
            ease: "power4.out",
            stagger: 0.055,
            delay: 0.06 * i,
          });
        });
      }

      // Everything under the headline follows it in, at the same rhythm.
      gsap.from("[data-cli-hero-fade]", {
        y: 16,
        opacity: 0,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.07,
        delay: 0.35,
      });

      // The ambient wash drifts on its own slow clock. It is a single
      // transform on one decorative layer, so it costs nothing per frame and
      // stops the top of the page from looking like a static screenshot.
      gsap.to("[data-cli-drift]", {
        xPercent: 3,
        yPercent: -4,
        scale: 1.06,
        duration: 14,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
      });

      // Scroll reveals. One pass per group, fired 85% down the viewport and
      // never again — a page this long must not re-animate on scroll-up.
      gsap.utils.toArray<HTMLElement>("[data-cli-reveal]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-cli-reveal-item]");
        const targets = items.length ? items : [group];
        // A table of 24 flags is not a hero; it gets a tighter, faster lift so
        // the reader is not waiting on rows below the fold they can already
        // see.
        const dense = targets.length > 12;
        gsap.from(targets, {
          y: dense ? 10 : 22,
          opacity: 0,
          duration: dense ? 0.4 : 0.7,
          ease: "power3.out",
          stagger: dense ? 0.022 : 0.06,
          scrollTrigger: {
            trigger: group,
            start: "top 88%",
            once: true,
          },
        });
      });

      // The connector hairline draws itself: the one graphic on the page that
      // is still built rather than rendered as a still.
      const trace = document.querySelector<HTMLElement>("[data-cli-trace]");
      if (trace) {
        gsap.fromTo(
          trace,
          { scaleY: 0 },
          {
            scaleY: 1,
            transformOrigin: "top center",
            ease: "none",
            scrollTrigger: {
              trigger: trace.parentElement,
              start: "top 78%",
              end: "bottom 55%",
              scrub: 0.6,
            },
          },
        );
      }

      // Route-scoped triggers can measure before fonts settle, which leaves a
      // reveal stuck at 88% on a heading that has already passed the line.
      ScrollTrigger.refresh();
    });

    return () => ctx.revert();
  }, []);

  return null;
}
