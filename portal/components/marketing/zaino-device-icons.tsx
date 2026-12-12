/**
 * Two Zaino product marks, drawn rather than borrowed.
 *
 * WHY OUR OWN SVGs. The CLI and the VS Code extension are Zaino products, not
 * the terminal or the editor they happen to run inside. Dropping in a generic
 * terminal glyph and Microsoft's blue VS Code icon would say "these are things
 * you already know" and hide the brand. Both marks below share one frame and
 * one Z monogram, differing only in the glyph around it, so they read as a
 * pair at 28–40px.
 *
 * `currentColor` throughout: the section's own tokens decide the colour, so
 * these never carry a hex that could drift from the palette.
 */

/** Shared rounded frame, so the pair is recognisably one family. */
function Frame() {
  return (
    <rect
      x="1"
      y="1"
      width="30"
      height="30"
      rx="9"
      stroke="currentColor"
      strokeOpacity="0.3"
      strokeWidth="1.5"
    />
  );
}

/** CLI: the Z monogram as a shell prompt, with the cursor bar after it. */
export function ZainoCliIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <Frame />
      <path
        d="M9.5 12h8.5l-8.5 8h8.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M21.5 20h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** VS Code extension: the same Z held between a pair of code brackets. */
export function ZainoVsCodeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <Frame />
      <path
        d="M11 10.5 7.5 16l3.5 5.5M21 10.5l3.5 5.5-3.5 5.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 13h5l-5 6h5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
