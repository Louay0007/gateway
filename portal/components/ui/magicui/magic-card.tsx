"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring } from "motion/react";

import { cn } from "@/lib/utils";

/**
 * MagicCard — Magic UI (MIT), vendored.
 *
 * A card whose border lights up under the pointer. Used for the marketing
 * cards that deserve emphasis (plan highlights, the featured tier) — not for
 * every card, because a glow that follows the cursor everywhere is a gimmick
 * and the page already has one beam.
 *
 * WHAT CHANGED FROM THE REGISTRY SOURCE:
 *
 *   1. `--color-background` / `--color-border` ARE NOT TAILWIND v4 THEME
 *      VARIABLES HERE. The original reads them from Magic UI's own theme;
 *      this app exposes `--background` and `--border` on `:root` and aliases
 *      them through `@theme inline`. Reading the wrong name yields an
 *      invalid gradient and the whole border disappears — verified by
 *      inspecting the computed `background`, not assumed.
 *   2. THE ORB MODE IS GONE. Its `mix-blend-screen` / `mix-blend-multiply`
 *      pair is tuned for a dark canvas and turns muddy on the snow palette;
 *      only the gradient border ships, which is what the marketing cards
 *      here need.
 *   3. POINTER EVENTS ARE LEFT ALONE for keyboard users — the card is
 *      decorative chrome over a normal element, so focus is not trapped.
 *
 * REDUCED MOTION: the border still highlights (a pointer-follow is a direct
 * response, not autonomous motion), but the spring is bypassed so it tracks
 * the cursor exactly.
 */
export function MagicCard({
  children,
  className,
  gradientSize = 220,
  gradientFrom = "var(--mkt-accent)",
  gradientTo = "var(--mkt-accent-glow)",
  gradientColor = "var(--mkt-accent)",
  gradientOpacity = 0.14,
  borderColor = "var(--mkt-line)",
  faceColor = "var(--mkt-surface)",
}: {
  children?: React.ReactNode;
  className?: string;
  gradientSize?: number;
  gradientFrom?: string;
  gradientTo?: string;
  gradientColor?: string;
  gradientOpacity?: number;
  /**
   * The hairline the card rests at when the pointer is elsewhere.
   *
   * A SECOND ADDITION, and load-bearing: the registry source falls back to
   * Tailwind's `--color-border`, which is a single global and resolves to a
   * 10% ink that is invisible on #cbe3f4. These cards sat on the snow canvas
   * with no edge at all until this was made a prop — checked on screen, not
   * inferred from the class name.
   */
  borderColor?: string;
  /**
   * The card's own face. The registry hardcodes `bg-background`, which on a
   * fixed-white marketing canvas is the page's own colour and leaves the card
   * looking like a hole rather than a surface.
   */
  faceColor?: string;
}) {
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);
  const sizeRef = useRef(gradientSize);

  useEffect(() => {
    sizeRef.current = gradientSize;
  }, [gradientSize]);

  const reset = useCallback(() => {
    mouseX.set(-sizeRef.current);
    mouseY.set(-sizeRef.current);
  }, [mouseX, mouseY]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY],
  );

  // A pointer that leaves the window entirely (to another app, or off the
  // page bottom) never fires the card's own leave, leaving the highlight
  // stuck at the edge. Reset on the window instead.
  useEffect(() => {
    const onGlobalOut = (e: PointerEvent) => {
      if (!e.relatedTarget) reset();
    };
    const onBlur = () => reset();
    window.addEventListener("pointerout", onGlobalOut);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerout", onGlobalOut);
      window.removeEventListener("blur", onBlur);
    };
  }, [reset]);

  return (
    <motion.div
      className={cn(
        "group relative isolate overflow-hidden rounded-[inherit] border border-transparent",
        className,
      )}
      onPointerMove={handlePointerMove}
      onPointerLeave={reset}
      style={{
        background: useMotionTemplate`
          linear-gradient(${faceColor} 0 0) padding-box,
          radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px,
            ${gradientFrom},
            ${gradientTo},
            ${borderColor} 100%
          ) border-box
        `,
      }}
    >
      <div aria-hidden className="absolute inset-px z-20 rounded-[inherit] bg-mkt-surface" />
      <motion.div
        aria-hidden
        suppressHydrationWarning
        className="pointer-events-none absolute inset-px z-30 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none"
        style={{
          background: useMotionTemplate`
            radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px,
              ${gradientColor},
              transparent 100%
            )
          `,
          opacity: gradientOpacity,
        }}
      />
      <div className="relative z-40">{children}</div>
    </motion.div>
  );
}
