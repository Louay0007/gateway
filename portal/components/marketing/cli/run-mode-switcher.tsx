"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";

import { Button } from "@/components/ui/button";
import { CommandChip } from "@/components/marketing/cli/command-chip";
import { cliContentFor } from "@/lib/content/cli";
import type { RunMode } from "@/lib/content/cli";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * The run-mode switcher.
 *
 * WHY THIS REPLACED SEVEN CARDS. Seven equal cards answer "what are the modes"
 * but not "which one do I want", which is the actual question — the reader is
 * choosing how much autonomy to hand an agent. A rail plus one large panel
 * turns the comparison into a decision: the options stay visible, and the
 * consequence of each gets the space to be read.
 *
 * THE INTERACTION IS A REAL TABLIST. Arrow keys move between modes, Home/End
 * jump to the ends, and each tab reports `aria-selected` with roving
 * `tabindex`, so a keyboard user is not tabbing through seven panels to reach
 * the content below. The panel crossfades rather than cutting, and the
 * command re-types so the eye lands on the part that changed.
 *
 * THE ANIMATION IS SKIPPED IN ONE CASE: reduced motion swaps instantly with no
 * crossfade and no typing, because a mode switch is a state change, not
 * information the motion is delivering.
 */
const EXIT_KEYS: Record<RunMode["exits"], string> = {
  "When you quit": "cli.modes.exits.quit",
  "When the task ends": "cli.modes.exits.done",
  Immediately: "cli.modes.exits.now",
};

const APPROVAL_KEYS: Record<RunMode["approval"], string> = {
  "Every call": "cli.modes.approval.every",
  Default: "cli.modes.approval.default",
  "Read-only": "cli.modes.approval.readOnly",
};

export function RunModeSwitcher() {
  const locale = useLocale();
  const t = useT();
  const { RUN_MODES } = cliContentFor(locale);
  const [active, setActive] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [typed, setTyped] = useState<string | null>(null);

  const mode = RUN_MODES[active]!;

  // Crossfade the panel on change. The initial mount is skipped: the panel is
  // already on screen, and fading it in a second time reads as a glitch.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = panel.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.34, ease: "power2.out" },
      );
      gsap.fromTo(
        el.querySelectorAll("[data-mode-fade]"),
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.4, ease: "power2.out", stagger: 0.05, delay: 0.04 },
      );
    }, el);
    return () => ctx.revert();
  }, [active]);

  // The command is revealed a few characters at a time. This is the same idea
  // as the hero terminal, at a fraction of the duration: it draws attention to
  // the flag that changed between two otherwise similar lines.
  useEffect(() => {
    const full = mode.command;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTyped(null);
      return;
    }
    setTyped("");
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      if (i >= full.length) {
        setTyped(null);
        window.clearInterval(id);
        return;
      }
      setTyped(full.slice(0, i));
    }, 12);
    return () => window.clearInterval(id);
  }, [mode.command]);

  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const last = RUN_MODES.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }, [active]);

  return (
    /* `items-start` keeps the panel at its own content height instead of
       stretching to the rail's — a grid row is as tall as its tallest child,
       and seven rail items are taller than most mode panels. */
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-8">
      {/* The rail. On a phone it is a horizontal strip of chips that scrolls;
          from lg it becomes the vertical index. */}
      <div
        role="tablist"
        aria-label={t("cli.modes.aria")}
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
        className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {RUN_MODES.map((m, i) => {
          const isActive = i === active;
          return (
            /* The shared Button, not a bare native one: the design gate treats
               a raw element as an author's claim that no primitive fits, and a
               tab is a control the primitive's focus, disabled and sizing
               behaviour should own. The variant is neutralised because the
               rail's selected state is its own treatment. */
            <Button
              key={m.name}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              role="tab"
              type="button"
              variant="ghost"
              id={`mode-tab-${i}`}
              aria-selected={isActive}
              aria-controls="mode-panel"
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActive(i)}
              className={[
                "group relative h-auto w-auto shrink-0 justify-start gap-2.5 rounded-lg px-3 py-2.5 text-left whitespace-normal transition-colors duration-200",
                "hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60",
                isActive
                  ? "bg-white/[0.07] text-white hover:bg-white/[0.07]"
                  : "text-white/50 hover:bg-white/[0.035] hover:text-white/85",
              ].join(" ")}
            >
              {/* The active marker: a violet bar that does the job a border
                  would, without boxing the tab in. */}
              <span
                aria-hidden
                className={[
                  "absolute inset-y-2 left-0 w-[2px] rounded-full transition-transform duration-300 ease-out",
                  isActive ? "scale-y-100 bg-[var(--mkt-accent)]" : "scale-y-0 bg-transparent",
                ].join(" ")}
              />
              <span className="font-mono text-[11px] tabular-nums text-white/25">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="grid gap-0.5">
                <span className="text-[13px] font-medium whitespace-nowrap">{m.name}</span>
                <span className="hidden text-[11.5px] text-white/35 lg:block">
                  {t(EXIT_KEYS[m.exits])}
                </span>
              </span>
            </Button>
          );
        })}
      </div>

      {/* The panel. Pre-rendered but only the active tab's content is
          exposed, so the reading order for a screen reader matches the tab. */}
      <div
        ref={panel}
        id="mode-panel"
        role="tabpanel"
        aria-labelledby={`mode-tab-${active}`}
        className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.025] p-5 sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--mkt-accent)]/40 to-transparent"
        />

        <div data-mode-fade>
          <h3 className="text-lg font-semibold tracking-[-0.02em] text-white">
            {mode.name}
          </h3>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/60">
            {mode.note}
          </p>
        </div>

        <div className="mt-4" data-mode-fade>
          <CommandChip command={typed ?? mode.command} />
        </div>

        <p className="mt-5 text-[13.5px] leading-relaxed text-[var(--mkt-body)]" data-mode-fade>
          {mode.detail}
        </p>

        <dl className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-px overflow-hidden rounded-lg border border-white/10 bg-white/10" data-mode-fade>
          <div className="bg-[var(--mkt-surface)] px-3 py-2.5">
            <dt className="text-[10.5px] font-medium tracking-[0.1em] text-white/35 uppercase">
              {t("cli.modes.ends")}
            </dt>
            <dd className="mt-0.5 text-[13px] text-white/85">{t(EXIT_KEYS[mode.exits])}</dd>
          </div>
          <div className="bg-[var(--mkt-surface)] px-3 py-2.5">
            <dt className="text-[10.5px] font-medium tracking-[0.1em] text-white/35 uppercase">
              {t("cli.modes.approval")}
            </dt>
            <dd className="mt-0.5 text-[13px] text-white/85">{t(APPROVAL_KEYS[mode.approval])}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
