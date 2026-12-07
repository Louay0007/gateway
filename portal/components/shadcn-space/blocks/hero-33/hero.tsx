import Link from "next/link";

/**
 * The landing hero.
 *
 * The artwork is supplied as a single 2880×1620 render of the seasonal
 * illustration (lossless WebP, so it is pixel-identical to the source SVG)
 * rather than rebuilt in markup: the piece is a watercolour collage of
 * fourteen masked plates, and any attempt to reproduce it in CSS lost the
 * brush edges. The wordmark and tagline are painted inside the artwork.
 *
 * TWO GROUNDS, ONE SEAM. The plate's own canvas is cream (#FFF5E8), so the
 * plate sits on cream. Its bottom edge is packed snow (#CBE0F2), and the
 * page below is that same snow blue (#CBE3F4) — so the invite row is on the
 * blue and the image gets a short fade into it, which removes the hard cream
 * line without painting over the snow.
 *
 * The invites sit below the poster rather than on top of it: every central
 * band of the illustration already carries Santa, the truck or the lockup,
 * so an overlay would cover the art it is meant to decorate.
 */
export default function Hero33() {
  return (
    <section id="hero" data-hero="" className="relative w-full">
      {/* 72px is the nav row; the second term is the announcement strip's
          published height, which drops to 0px when the visitor dismisses it. */}
      <div
        className="relative bg-[#fff5e8]"
        style={{ paddingTop: "calc(72px + var(--zaino-banner-h, 2.75rem))" }}
      >
        {/* 2× source, so it stays crisp on retina and when the browser
            upscales the 16:9 plate for wide screens. */}
        <img
          src="/hero/christmas-hero.webp"
          srcSet="/hero/christmas-hero-1440.webp 1440w, /hero/christmas-hero.webp 2880w"
          sizes="100vw"
          width={2880}
          height={1620}
          alt="Zaino AI — a watercolour Christmas street: two snow-covered houses, Santa, a red pickup carrying a tree, and the Zaino AI wordmark with “One API for every model”."
          fetchPriority="high"
          decoding="async"
          draggable={false}
          className="block w-full select-none"
        />

        {/* Snow to snow: the plate's last rows average #cbe0f2, so this
            lands on --mkt-bg with no visible edge. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[9%] bg-gradient-to-b from-transparent to-[#cbe3f4]"
        />
      </div>

      <div className="relative z-10 bg-[#cbe3f4]">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-4 pb-10 pt-3 text-center sm:flex-row sm:justify-center sm:gap-4 sm:pb-14">
          <Link
            href="/sign-up"
            className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#8f1a00] px-7 text-sm font-semibold text-[#fff5e8] shadow-[0_10px_24px_-14px_rgba(20,36,47,0.7)] transition-colors hover:bg-[#a51f00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f1a00] sm:w-auto"
          >
            Get an API key
          </Link>
          <Link
            href="/docs"
            className="inline-flex h-12 w-full items-center justify-center rounded-full border border-[#14242f]/20 bg-white/45 px-7 text-sm font-semibold text-[#14242f] transition-colors hover:border-[#14242f]/35 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8f1a00] sm:w-auto"
          >
            Read the docs
          </Link>
        </div>
      </div>
    </section>
  );
}
