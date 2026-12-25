"use client";

import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CLI_FACTS } from "@/lib/content/cli";

/**
 * The hero terminal, typed.
 *
 * WHAT IS REAL AND WHAT IS STAGED. Every command, prompt and output line below
 * is what the shipping CLI actually prints — the install line, the device-code
 * sign-in, the `ready` smoke test, the version. Only the *timing* is invented:
 * the page waits between characters so the reader can watch the sequence the
 * page is describing. Nothing here claims a session that did not happen, and
 * there is no fake latency, spinner or progress bar.
 *
 * WHY IT TYPES RATHER THAN FADES IN. A terminal that appears fully formed is a
 * screenshot; one that types is the product. This is the one place on the page
 * where motion carries meaning — it demonstrates the install path in the order
 * a person experiences it.
 *
 * ACCESSIBILITY. The full sequence is present in the DOM from the first render
 * as a `<pre>` the sighted loop replaces, so a screen reader gets the whole
 * transcript at once and never hears it character by character. The animation
 * is `aria-hidden`, and the replay control is a real button with a label.
 * Reduced motion renders the finished transcript immediately.
 */

type Segment =
  | { kind: "cmd"; text: string; pause?: number }
  | { kind: "out"; text: string; tone?: "dim" | "ok" | "accent"; pause?: number }
  | { kind: "blank"; pause?: number };

const SCRIPT: Segment[] = [
  { kind: "cmd", text: CLI_FACTS.install },
  { kind: "out", text: "added 1 package in 2s", tone: "dim", pause: 350 },
  { kind: "blank" },
  { kind: "cmd", text: CLI_FACTS.signIn },
  { kind: "out", text: "Open https://zaino-ai.com/device and enter code:", tone: "dim" },
  { kind: "out", text: "  K7QP-2M4R", tone: "accent" },
  { kind: "out", text: "✓ signed in · key stored in ~/.zaino", tone: "ok", pause: 450 },
  { kind: "blank" },
  { kind: "cmd", text: CLI_FACTS.smoke },
  { kind: "out", text: "ready", tone: "ok", pause: 400 },
  { kind: "blank" },
  { kind: "cmd", text: "zaino --version" },
  { kind: "out", text: CLI_FACTS.version, tone: "dim" },
];

/** The finished transcript, for screen readers and reduced-motion. */
const TRANSCRIPT = SCRIPT.map((s) =>
  s.kind === "cmd" ? `$ ${s.text}` : s.kind === "out" ? s.text : "",
).join("\n");

export function CliTerminal() {
  const t = useT();
  const [lines, setLines] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const timer = useRef<number | null>(null);
  const reduced = useRef(false);

  const clear = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const run = useCallback(() => {
    clear();
    setLines([]);
    setDone(false);

    // Reduced motion gets the end state, not a faster animation.
    if (reduced.current) {
      setLines(SCRIPT.map((s) => (s.kind === "cmd" ? `$ ${s.text}` : s.kind === "out" ? s.text : "")));
      setDone(true);
      return;
    }

    let i = 0;
    let char = 0;
    let current = "";
    const tick = () => {
      if (i >= SCRIPT.length) {
        setDone(true);
        return;
      }
      const seg = SCRIPT[i]!;

      if (seg.kind === "blank") {
        setLines((prev) => [...prev, ""]);
        i += 1;
        char = 0;
        current = "";
        timer.current = window.setTimeout(tick, 140);
        return;
      }

      const full = seg.kind === "cmd" ? `$ ${seg.text}` : seg.kind === "out" ? seg.text : "";
      // Commands are typed; output lands in a burst of a few characters, the
      // way a program writes rather than a person typing.
      const step = seg.kind === "cmd" ? 1 : 6;

      if (char === 0) {
        current = "";
        setLines((prev) => [...prev, ""]);
      }

      current = full.slice(0, Math.min(char + step, full.length));
      const at = i;
      setLines((prev) => {
        const next = prev.slice(0, -1);
        next.push(current);
        return next.slice(0, at + 1);
      });
      char += step;

      if (char >= full.length) {
        i += 1;
        char = 0;
        timer.current = window.setTimeout(tick, seg.pause ?? 180);
      } else {
        timer.current = window.setTimeout(tick, seg.kind === "cmd" ? 26 : 10);
      }
    };

    tick();
  }, [clear]);

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    run();
    return clear;
  }, [run, clear]);

  /* EMBEDDED FORM. This block only ever mounts inside the hero's window
   *  (components/marketing/cli/hero-terminal.tsx), so it carries no chassis of
   *  its own — the outer figure owns the border, the shadow and the hairline.
   *  A frame around a frame read as two cards glued together. */
  return (
    <figure className="relative">
      <figcaption className="mb-1 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-mono text-[11px] tracking-[0.04em] text-white/45">
          <span className="size-2 rounded-full bg-white/15" aria-hidden />
          {t("cliTerm.firstRun")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={run}
          aria-label={t("cliTerm.replay")}
          className="shrink-0 text-white/40 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="size-3.5" aria-hidden />
        </Button>
      </figcaption>

      {/* The transcript for assistive tech: complete on first paint, so the
          typed characters below never become the only copy of the content. */}
      <pre className="sr-only">{TRANSCRIPT}</pre>

      {/* `min-h` reserves the finished height so the panel does not grow line
       *  by line while the script types — a card that resizes as it animates
       *  pushes everything below it. */}
      <div
        aria-hidden
        className="relative min-h-[9.5rem] font-mono text-[11px] leading-[1.7] text-white/70"
      >
        {lines.map((line, idx) => {
          const isCmd = line.startsWith("$ ");
          const isCaret = !done && idx === lines.length - 1;
          return (
            <div
              key={idx}
              className={
                isCmd
                  ? "whitespace-pre-wrap break-words text-white"
                  : /^(✓|ready)/.test(line)
                    ? "whitespace-pre-wrap break-words text-[var(--success)]"
                    : /K7QP/.test(line)
                      ? "whitespace-pre-wrap break-words text-[var(--mkt-accent)]"
                      : "whitespace-pre-wrap break-words text-white/45"
              }
            >
              {line || " "}
              {isCaret ? <Caret /> : null}
            </div>
          );
        })}
        {lines.length === 0 ? <Caret /> : null}
      </div>

    </figure>
  );
}

/** The block cursor. CSS-animated so it keeps blinking after the GSAP loop
 *  has finished and torn itself down. */
function Caret() {
  return (
    <span
      aria-hidden
      className="ml-0.5 inline-block h-[1.05em] w-[7px] translate-y-[2px] bg-[var(--mkt-accent)] motion-safe:animate-[cli-caret_1.05s_steps(1,end)_infinite]"
    />
  );
}
