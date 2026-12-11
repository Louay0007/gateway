import Image from "next/image";

import { CliTerminal } from "@/components/marketing/cli/cli-terminal";
import { CLI_FACTS } from "@/lib/content/cli";

/**
 * The hero's terminal: the real TUI, framed as a window.
 *
 * THE SCREENSHOT IS THE PRODUCT. `tui.png` is a capture of the actual
 * interactive session — the ASCII glyph, the input prompt, `Zaino Fable`,
 * Plan/Act, the auto-approve line — not a mock-up drawn in HTML. Reproducing
 * it in CSS would be a copy of the product pretending to be the product, and
 * it would drift the first time the TUI changed. The caption below the frame
 * is what keeps it honest: it says this is the TUI, at this version.
 *
 * THE TYPED TRANSCRIPT SITS INSIDE THE SAME CHASSIS, ABOVE THE SCREENSHOT.
 * That pairing is the page's argument in one picture: the typed block is
 * *how you get here* (install, sign in, prove the key) and the screenshot is
 * *what you get* (the session). Splitting them across two cards would have
 * made the hero two competing panels; one chassis with a divider reads as a
 * single progression.
 *
 * THE CROP IS MEASURED, NOT GUESSED. The source capture is 1992×1384 with a
 * #1e1e1d ground and the session occupying 956×665 of it. The delivered asset
 * is a 1027×729 crop — the content plus even padding — so the frame's own
 * ratio comes from the pixels rather than a fixed box that would letterbox or
 * crop the interface. `next/image` is given both dimensions for layout
 * stability, and `sizes` matches the column it actually renders in.
 */
export function HeroTerminal() {
  return (
    <figure className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#1e1e1d] shadow-[0_28px_90px_-28px_rgba(0,0,0,0.95)]">
      {/* Chrome: the window says what it is, and the second panel says which
       *  build — the same version the rest of the page documents. */}
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#171716] px-4 py-2.5">
        <span className="flex items-center gap-2 font-mono text-[11px] tracking-[0.04em] text-white/45">
          <span className="size-2 rounded-full bg-white/15" aria-hidden />
          zaino — interactive session
        </span>
        <span className="rounded border border-white/12 px-1.5 py-0.5 font-mono text-[10px] text-white/35">
          v{CLI_FACTS.version}
        </span>
      </figcaption>

      {/* GROUND MATCHES THE CAPTURE, EXACTLY. The screenshot's own background
       *  is #1e1e1d; painting this block on the violet-tinted `--mkt-surface`
       *  left a visible seam where the image started, which read as a pasted
       *  picture rather than one screen. Both panes now share the captured
       *  ground, and the divider is the only thing between them. */}
      <div className="bg-[#1e1e1d] px-5 pt-3.5 pb-2">
        {/* Getting here: the three commands, typed. */}
        <CliTerminal />
      </div>

      {/* What you get: the session itself. */}
      <div className="relative bg-[#1e1e1d]">
        <Image
          src="/images/cli/tui.png"
          alt="The Zaino CLI interactive session: the Zaino glyph drawn in ASCII, the prompt “What can I do for you?”, the input line, and the status bar showing Zaino Fable, Plan and Act modes with auto-approve enabled."
          width={1027}
          height={729}
          sizes="(max-width: 1024px) 100vw, 560px"
          className="block h-auto w-full"
          priority
        />
      </div>

      {/* A hairline of light along the top edge: the glow of a screen rather
       *  than a decoration. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--mkt-accent)]/45 to-transparent"
      />
    </figure>
  );
}
